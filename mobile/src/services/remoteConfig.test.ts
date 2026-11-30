import { createMemoryStore } from "./storage/memory";
import { createRemoteConfig } from "./remoteConfig";

describe("public app configuration", () => {
  const url = "https://example.com/config.json";
  const timeoutMs = 500;

  afterEach(() => jest.restoreAllMocks());

  it("caches only known values and reloads them offline", async () => {
    const storage = createMemoryStore();
    const fetchConfig = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ magic_ai_new_badge: false, unrelated: "discard" })),
      );
    expect(await createRemoteConfig(storage, url).load({ timeoutMs })).toEqual({
      magic_ai_new_badge: "false",
    });

    fetchConfig.mockRejectedValue(new Error("offline"));
    expect(await createRemoteConfig(storage, url).load({ timeoutMs })).toEqual({
      magic_ai_new_badge: "false",
    });
    expect(await createRemoteConfig(storage, "https://example.com/other.json").load({ timeoutMs })).toEqual(
      {},
    );
  });

  it("uses defaults without an HTTPS endpoint", async () => {
    const fetchConfig = jest.spyOn(globalThis, "fetch");
    expect(
      await createRemoteConfig(createMemoryStore(), "http://example.com/config.json").load({ timeoutMs }),
    ).toEqual({});
    expect(fetchConfig).not.toHaveBeenCalled();
  });
});
