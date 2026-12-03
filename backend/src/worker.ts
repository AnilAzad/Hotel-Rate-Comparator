import 'dotenv/config';
import { NativeConnection, Worker } from '@temporalio/worker';
import * as activities from './activities/supplierActivities';

async function run() {
  const address = process.env.TEMPORAL_ADDRESS ?? 'localhost:7233';
  const connection = await NativeConnection.connect({ address });
  const worker = await Worker.create({
    connection,
    namespace: process.env.TEMPORAL_NAMESPACE ?? 'default',
    taskQueue: process.env.TEMPORAL_TASK_QUEUE ?? 'hotel-rate-comparator',
    workflowsPath: require.resolve('./workflows'),
    activities
  });
  console.log('Temporal worker started on task queue: hotel-rate-comparator');
  await worker.run();
}

run().catch((error) => {
  console.error('Worker failed:', error);
  process.exit(1);
});
