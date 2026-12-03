import { Router } from 'express';
import { Connection, WorkflowNotFoundError, WorkflowExecutionAlreadyStartedError } from '@temporalio/client';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import type { HotelSearchInput } from '../types/hotel';

const schema = z.object({
  city: z.string().trim().min(2).max(100),
  checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
}).refine((value) => value.checkOut > value.checkIn, {
  message: 'Check-out date must be after check-in date', path: ['checkOut']
});

export function createHotelRouter() {
  const router = Router();
  router.post('/search-hotels', async (req, res) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues.map((issue) => issue.message).join(', ') });
      return;
    }

    try {
      const connection = await Connection.connect({ address: process.env.TEMPORAL_ADDRESS ?? 'localhost:7233' });
      const { Client } = await import('@temporalio/client');
      const client = new Client({ connection });
      const workflowId = `hotel-search-${randomUUID()}`;
      await client.workflow.start('hotelSearchWorkflow', {
        taskQueue: process.env.TEMPORAL_TASK_QUEUE ?? 'hotel-rate-comparator',
        workflowId,
        args: [parsed.data as HotelSearchInput]
      });
      res.status(202).json({ workflowId, status: 'RUNNING' });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to start hotel search' });
    }
  });

  router.get('/search-hotels/:workflowId', async (req, res) => {
    try {
      const connection = await Connection.connect({ address: process.env.TEMPORAL_ADDRESS ?? 'localhost:7233' });
      const { Client } = await import('@temporalio/client');
      const client = new Client({ connection });
      const handle = client.workflow.getHandle(req.params.workflowId);
      const description = await handle.describe();
      if (description.status.name === 'COMPLETED') {
        const result = await handle.result();
        res.json({ workflowId: req.params.workflowId, status: 'COMPLETED', ...result });
        return;
      }
      if (description.status.name === 'FAILED' || description.status.name === 'CANCELLED' || description.status.name === 'TERMINATED' || description.status.name === 'TIMED_OUT') {
        let errorMessage = `Workflow ${description.status.name.toLowerCase()}`;
        try { await handle.result(); } catch (error) { errorMessage = error instanceof Error ? error.message : errorMessage; }
        res.json({ workflowId: req.params.workflowId, status: description.status.name, error: errorMessage });
        return;
      }
      res.json({ workflowId: req.params.workflowId, status: 'RUNNING' });
    } catch (error) {
      if (error instanceof WorkflowNotFoundError) {
        res.status(404).json({ error: 'Search workflow not found' });
        return;
      }
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to read search status' });
    }
  });

  router.delete('/search-hotels/:workflowId', async (req, res) => {
    try {
      const connection = await Connection.connect({ address: process.env.TEMPORAL_ADDRESS ?? 'localhost:7233' });
      const { Client } = await import('@temporalio/client');
      const client = new Client({ connection });
      await client.workflow.getHandle(req.params.workflowId).cancel();
      res.status(202).json({ workflowId: req.params.workflowId, status: 'CANCEL_REQUESTED' });
    } catch (error) {
      if (error instanceof WorkflowNotFoundError) {
        res.status(404).json({ error: 'Search workflow not found' });
        return;
      }
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to cancel search' });
    }
  });
  return router;
}
