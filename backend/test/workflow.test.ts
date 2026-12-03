
import { TestWorkflowEnvironment } from '@temporalio/testing';
import { Worker } from '@temporalio/worker';

import { hotelSearchWorkflow } from '../src/workflows/hotelSearchWorkflow';

import type {
  Hotel,
  HotelSearchInput
} from '../src/types/hotel';

// Test input
const input: HotelSearchInput = {
  city: 'Bengaluru',
  checkIn: '2027-01-10',
  checkOut: '2027-01-12'
};

// Sample hotels
const hotelA: Hotel = {
  hotelId: 'a',
  name: 'Hotel A',
  price: 100,
  supplier: 'Supplier A'
};

const hotelB: Hotel = {
  hotelId: 'b',
  name: 'Hotel B',
  price: 90,
  supplier: 'Supplier B'
};

// Extract original Temporal workflow error messages.
function getErrorMessages(error: unknown): string[] {
  if (!error || typeof error !== 'object') {
    return [];
  }

  const current = error as {
    message?: unknown;
    cause?: unknown;
  };

  const messages =
    typeof current.message === 'string'
      ? [current.message]
      : [];

  return [
    ...messages,
    ...getErrorMessages(current.cause)
  ];
}

// Verify expected workflow failure.
async function expectWorkflowFailure(
  promise: Promise<unknown>,
  expectedMessage: string
): Promise<void> {
  let caughtError: unknown;

  try {
    await promise;
  } catch (error) {
    caughtError = error;
  }

  expect(caughtError).toBeDefined();

  const messages = getErrorMessages(caughtError);

  expect(messages.join(' ')).toContain(expectedMessage);
}

describe('hotelSearchWorkflow', () => {
  let env: TestWorkflowEnvironment;

  let testCounter = 0;

  // Start Temporal test server.
  beforeAll(async () => {
    env = await TestWorkflowEnvironment.createLocal();
  }, 60000);

  // Clean up Temporal environment.
  afterAll(async () => {
    await env?.teardown();
  }, 30000);

  // Execute workflow with mock supplier activities.
  async function execute(
    a: () => Promise<Hotel[]>,
    b: () => Promise<Hotel[]>
  ) {
    testCounter++;

    const taskQueue = `hotel-test-${testCounter}`;

    const worker = await Worker.create({
      connection: env.nativeConnection,
      taskQueue,
      workflowsPath: require.resolve('../src/workflows'),
      activities: {
        fetchSupplierA: a,
        fetchSupplierB: b
      }
    });

    return worker.runUntil(
      env.client.workflow.execute(hotelSearchWorkflow, {
        taskQueue,
        workflowId: `hotel-test-workflow-${testCounter}`,
        args: [input]
      })
    );
  }

  // Test 1: Supplier A is cheaper.
  it('returns Supplier A when A is cheaper', async () => {
    const result = await execute(
      async () => [hotelA],
      async () => [{ ...hotelB, price: 120 }]
    );

    expect(result.bestHotel.supplier).toBe('Supplier A');
  });

  // Test 2: Supplier B is cheaper.
  it('returns Supplier B when B is cheaper', async () => {
    const result = await execute(
      async () => [hotelA],
      async () => [hotelB]
    );

    expect(result.bestHotel.supplier).toBe('Supplier B');
  });

  // Test 3: Supplier A wins equal-price tie.
  it('breaks equal-price ties in favor of Supplier A', async () => {
    const result = await execute(
      async () => [hotelA],
      async () => [{ ...hotelB, price: 100 }]
    );

    expect(result.bestHotel.supplier).toBe('Supplier A');
  });

  // Test 4: Supplier B works when A fails.
  it('uses B when A fails', async () => {
    const result = await execute(
      async () => {
        throw new Error('A offline');
      },
      async () => [hotelB]
    );

    expect(result.bestHotel.supplier).toBe('Supplier B');
  });

  // Test 5: Both suppliers fail.
  it('fails clearly when both suppliers fail', async () => {
    await expectWorkflowFailure(
      execute(
        async () => {
          throw new Error('A offline');
        },
        async () => {
          throw new Error('B offline');
        }
      ),
      'Both suppliers failed'
    );
  });

  // Test 6: One supplier returns empty results.
  it('uses the available result when one supplier is empty', async () => {
    const result = await execute(
      async () => [],
      async () => [hotelB]
    );

    expect(result.bestHotel.hotelId).toBe('b');
  });

  // Test 7: Both suppliers return empty results.
  it('returns No hotels found when both suppliers are empty', async () => {
    await expectWorkflowFailure(
      execute(
        async () => [],
        async () => []
      ),
      'No hotels found'
    );
  });

  // Test 8: Supplier A retries and succeeds.
  it('retries Supplier A twice and succeeds on the third attempt', async () => {
    let attempts = 0;

    const result = await execute(
      async () => {
        attempts++;

        if (attempts < 3) {
          throw new Error('temporary');
        }

        return [hotelA];
      },
      async () => []
    );

    expect(attempts).toBe(3);
    expect(result.bestHotel.hotelId).toBe('a');
  });

  // Test 9: Slow supplier exceeds activity deadline.
  it(
    'ignores a supplier that exceeds the five-second deadline',
    async () => {
      const result = await execute(
        async () =>
          new Promise<Hotel[]>((resolve) => {
            setTimeout(() => resolve([hotelA]), 7000);
          }),
        async () => [hotelB]
      );

      expect(result.bestHotel.supplier).toBe('Supplier B');
    },
    15000
  );
});
