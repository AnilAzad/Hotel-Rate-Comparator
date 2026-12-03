import { ApplicationFailure } from "@temporalio/common";
import { proxyActivities } from "@temporalio/workflow";
import type * as activities from "../activities/supplierActivities";

import type {
  Hotel,
  HotelSearchInput,
  HotelSearchResult,
  SupplierName,
} from "../types/hotel";

// Configure Temporal activity execution.
const { fetchSupplierA, fetchSupplierB } = proxyActivities<typeof activities>({
  startToCloseTimeout: "5 seconds",
  scheduleToCloseTimeout: "5 seconds",

  retry: {
    initialInterval: "200 milliseconds",
    backoffCoefficient: 2,
    maximumInterval: "1 second",
    maximumAttempts: 3,
  },
});

interface SupplierOutcome {
  supplier: SupplierName;
  hotels: Hotel[];
  error?: string;
}

// Execute each supplier independently.
async function runSupplier(
  supplier: SupplierName,
  activity: (input: HotelSearchInput) => Promise<Hotel[]>,
  input: HotelSearchInput,
): Promise<SupplierOutcome> {
  try {
    const hotels = await activity(input);

    return {
      supplier,
      hotels,
    };
  } catch (error: unknown) {
    return {
      supplier,
      hotels: [],
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export async function hotelSearchWorkflow(
  input: HotelSearchInput,
): Promise<HotelSearchResult> {
  // Fetch both suppliers concurrently.
  const [a, b] = await Promise.all([
    runSupplier("Supplier A", fetchSupplierA, input),
    runSupplier("Supplier B", fetchSupplierB, input),
  ]);

  // Combine valid hotel results.
  const hotels = [...a.hotels, ...b.hotels].filter(
    (hotel) => Number.isFinite(hotel.price) && hotel.price >= 0,
  );

  // Handle failure scenarios.
  if (hotels.length === 0) {
    if (!a.error && !b.error) {
      throw ApplicationFailure.nonRetryable("No hotels found", "NoHotelsFound");
    }

    if (a.error && b.error) {
      throw ApplicationFailure.nonRetryable(
        `Both suppliers failed. ${a.error}; ${b.error}`,
        "BothSuppliersFailed",
      );
    }

    throw ApplicationFailure.nonRetryable(
      a.error ?? b.error ?? "No hotels found",
      "SupplierFailure",
    );
  }

  // Sort by price.
  // Supplier A wins equal-price comparisons.
  hotels.sort(
    (left, right) =>
      left.price - right.price ||
      (left.supplier === right.supplier
        ? 0
        : left.supplier === "Supplier A"
          ? -1
          : 1) ||
      left.hotelId.localeCompare(right.hotelId),
  );

  return {
    bestHotel: hotels[0],
    alternatives: hotels.slice(1),
  };
}
