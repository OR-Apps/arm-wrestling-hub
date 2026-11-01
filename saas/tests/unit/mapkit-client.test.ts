import { afterEach, beforeEach, expect, it, vi } from "vitest";

// Provider boundaries are stubbed explicitly: these tests prove our loading/renewal/privacy behavior, not real Apple acceptance.
const apple = vi.hoisted(() => {
  const sdk: Record<string, unknown> = {};
  Object.assign(sdk, {
    init: vi.fn(),
    addEventListener: vi.fn(),
    load: vi.fn(async () => sdk),
    Search: vi.fn(),
  });
  return { sdk, load: vi.fn(async () => sdk) };
});
vi.mock("@apple/mapkit-loader", () => ({ load: apple.load }));
beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubGlobal("navigator", { language: "en-US" });
});
afterEach(() => vi.unstubAllGlobals());

it("does not load Apple's SDK when the server cannot authorize the map", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: false })),
  );
  const { loadMapKit, MAP_UNAVAILABLE } =
    await import("../../src/components/mapkit-client");
  await expect(loadMapKit()).rejects.toThrow(MAP_UNAVAILABLE);
  expect(apple.load).not.toHaveBeenCalled();
});
it("shares lazy SDK initialization and renews transient authorization without a caller-selected domain or scope", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ token: "synthetic-initial" }),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ token: "synthetic-renewed" }),
    });
  vi.stubGlobal("fetch", fetch);
  const { loadMapKit, APPLE_MAPKIT_VERSION } =
    await import("../../src/components/mapkit-client");
  await Promise.all([loadMapKit(), loadMapKit(["services"])]);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledWith("/api/v1/maps/token", {
    cache: "no-store",
  });
  expect(apple.load).toHaveBeenCalledTimes(1);
  expect(apple.load).toHaveBeenCalledWith({ version: APPLE_MAPKIT_VERSION });
  const options = vi.mocked(apple.sdk.init as ReturnType<typeof vi.fn>).mock
    .calls[0][0] as {
    authorizationCallback: (done: (token: string) => void) => void;
  };
  const done = vi.fn();
  options.authorizationCallback(done);
  expect(done).toHaveBeenLastCalledWith("synthetic-initial");
  options.authorizationCallback(done);
  await vi.waitFor(() =>
    expect(done).toHaveBeenLastCalledWith("synthetic-renewed"),
  );
  expect(fetch).toHaveBeenCalledTimes(2);
});
it("notifies and detaches unavailable-map observers without exporting provider diagnostics", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      json: async () => ({ token: "synthetic" }),
    })),
  );
  const { loadMapKit, listenForMapFailure } =
    await import("../../src/components/mapkit-client");
  const failed = vi.fn(),
    stop = listenForMapFailure(failed);
  await loadMapKit();
  const callback = vi.mocked(
    apple.sdk.addEventListener as ReturnType<typeof vi.fn>,
  ).mock.calls[0][1];
  callback({ message: "Provider internal diagnostic" });
  expect(failed).toHaveBeenCalledWith();
  stop();
  callback({ message: "Provider internal diagnostic" });
  expect(failed).toHaveBeenCalledTimes(1);
});
it("searches only an explicitly supplied bounded place query with provider location tracking disabled", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      json: async () => ({ token: "synthetic" }),
    })),
  );
  const search = vi.fn(async () => ({
    places: [
      {
        formattedAddress: "Fixture city",
        coordinate: { latitude: 1, longitude: 2 },
        locality: "Fixture",
        administrativeArea: "Region",
        countryCode: "US",
      },
    ],
  }));
  vi.mocked(apple.sdk.Search as ReturnType<typeof vi.fn>).mockImplementation(
    function () {
      return { search };
    },
  );
  const { searchMapPlaces } =
    await import("../../src/components/mapkit-client");
  const result = await searchMapPlaces("  " + "a".repeat(180) + "  ");
  expect(search).toHaveBeenCalledWith("a".repeat(150));
  expect(apple.sdk.Search).toHaveBeenCalledWith({
    language: "en-US",
    getsUserLocation: false,
    includeAddresses: true,
    includePointsOfInterest: false,
  });
  expect(result).toEqual([
    {
      label: "Fixture city",
      point: { latitude: 1, longitude: 2 },
      city: "Fixture",
      region: "Region",
      country: "US",
    },
  ]);
});
