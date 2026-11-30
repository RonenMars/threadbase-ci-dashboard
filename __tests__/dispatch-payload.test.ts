import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"

// lib/projects reads validated env at import time; stub what it needs.
vi.mock("@/lib/env", () => ({
  env: {
    TB_MOBILE_REPO: "owner/mobile",
    TB_MOBILE_IOS_WORKFLOW_ID: "deploy-ios.yml",
    TB_MOBILE_ANDROID_WORKFLOW_ID: "deploy-android.yml",
    TB_MOBILE_QA_WORKFLOW_ID: "qa.yml",
    TB_STREAMER_REPO: "owner/streamer",
    TB_STREAMER_WORKFLOW_ID: "release.yml",
  },
}))
vi.mock("@/lib/github-app", () => ({
  getInstallationToken: vi.fn(async () => "test-token"),
}))

const { triggerDispatch } = await import("@/lib/github")
const { getProject, projectIdForWorkflowRun } = await import("@/lib/projects")

describe("triggerDispatch payload", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 204 })))
  })
  afterEach(() => vi.unstubAllGlobals())

  function lastRequest() {
    const [url, init] = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0]
    return { url: url as string, body: JSON.parse(init.body as string) }
  }

  describe("tb-mobile-ios", () => {
    const ios = getProject("tb-mobile-ios")!

    async function dispatchAndReadBody(release_notes?: string) {
      await triggerDispatch(ios, {
        deploy_ref: "feat/my-branch",
        target: "testflight",
        ...(release_notes ? { release_notes } : {}),
      })
      return lastRequest().body
    }

    it("targets the mobile repo + iOS workflow", async () => {
      await dispatchAndReadBody()
      expect(lastRequest().url).toContain("owner/mobile/actions/workflows/deploy-ios.yml/")
    })

    it("sends deploy_ref as the git ref", async () => {
      const body = await dispatchAndReadBody()
      expect(body.ref).toBe("feat/my-branch")
    })

    // GitHub answers 422 to any input the workflow does not declare. deploy_ref
    // must be there too: the workflow checks it out, not the dispatch `ref`.
    it("sends only inputs deploy-ios.yml declares", async () => {
      const body = await dispatchAndReadBody()
      expect(Object.keys(body.inputs).sort()).toEqual(["correlation_id", "deploy_ref", "target"])
      expect(body.inputs.deploy_ref).toBe("feat/my-branch")
    })

    it("includes release_notes when provided", async () => {
      const body = await dispatchAndReadBody("what's new")
      expect(body.inputs.release_notes).toBe("what's new")
    })
  })

  describe("tb-mobile-android", () => {
    it("targets the Android workflow and sends only inputs it declares", async () => {
      await triggerDispatch(getProject("tb-mobile-android")!, {
        deploy_ref: "feat/my-branch",
        android_track: "internal",
      })
      const { url, body } = lastRequest()
      expect(url).toContain("owner/mobile/actions/workflows/deploy-android.yml/")
      expect(body.ref).toBe("feat/my-branch")
      expect(Object.keys(body.inputs).sort()).toEqual(["android_track", "correlation_id", "deploy_ref"])
      expect(body.inputs.android_track).toBe("internal")
    })
  })

  describe("tb-mobile-qa", () => {
    const qa = getProject("tb-mobile-qa")!

    it("targets qa.yml in the mobile repo with ref, groups and deploy_ref", async () => {
      await triggerDispatch(qa, {
        deploy_ref: "feat/my-branch",
        platform: "ios",
        groups: "qa,design",
      })
      const { url, body } = lastRequest()
      expect(url).toContain("owner/mobile/actions/workflows/qa.yml")
      expect(body.ref).toBe("feat/my-branch")
      expect(body.inputs).toMatchObject({
        platform: "ios",
        deploy_ref: "feat/my-branch",
        groups: "qa,design",
      })
      expect(body.inputs).not.toHaveProperty("release_notes")
    })

    it("includes release_notes when provided", async () => {
      await triggerDispatch(qa, {
        deploy_ref: "main",
        platform: "all",
        groups: "qa",
        release_notes: "try the new picker",
      })
      expect(lastRequest().body.inputs.release_notes).toBe("try the new picker")
    })
  })

  describe("tb-streamer", () => {
    const streamer = getProject("tb-streamer")!

    it("targets the streamer repo + workflow and serializes publish", async () => {
      await triggerDispatch(streamer, {
        deploy_ref: "main",
        deployment_env: "fly-prod",
        publish: true,
      })
      const { url, body } = lastRequest()
      expect(url).toContain("owner/streamer/actions/workflows/release.yml")
      expect(body.ref).toBe("main")
      // workflow_dispatch inputs are always strings, so the boolean is serialized.
      expect(body.inputs.deployment_env).toBe("fly-prod")
      expect(body.inputs.publish).toBe("true")
    })
  })

  // Both workflows echo correlation_id into run-name; it is the only handle the
  // dashboard has on the run it started, since dispatch answers 204 with no id.
  describe("correlation id", () => {
    const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

    it("sends a generated uuid to tb-mobile-ios and returns it", async () => {
      const returned = await triggerDispatch(getProject("tb-mobile-ios")!, {
        deploy_ref: "main",
        target: "testflight",
      })
      expect(returned).toMatch(UUID)
      expect(lastRequest().body.inputs.correlation_id).toBe(returned)
    })

    it("sends a generated uuid to tb-streamer and returns it", async () => {
      const returned = await triggerDispatch(getProject("tb-streamer")!, {
        deploy_ref: "main",
        deployment_env: "fly-demo",
        publish: false,
      })
      expect(returned).toMatch(UUID)
      expect(lastRequest().body.inputs.correlation_id).toBe(returned)
    })

    it("uses a fresh id per dispatch so runs never collide", async () => {
      const mobile = getProject("tb-mobile-ios")!
      const inputs = { deploy_ref: "main", target: "testflight" } as const
      const first = await triggerDispatch(mobile, { ...inputs })
      const second = await triggerDispatch(mobile, { ...inputs })
      expect(first).not.toBe(second)
    })
  })
})

// Deploy and QA share tb-mobile's repo, so a webhook routed by repo alone would
// file QA runs (and every CI run) under Deploy.
describe("projectIdForWorkflowRun", () => {
  it("routes each tb-mobile workflow to its own project", () => {
    expect(projectIdForWorkflowRun("owner/mobile", ".github/workflows/deploy-ios.yml", 1)).toBe("tb-mobile-ios")
    expect(projectIdForWorkflowRun("owner/mobile", ".github/workflows/deploy-android.yml", 5)).toBe("tb-mobile-android")
    expect(projectIdForWorkflowRun("owner/mobile", ".github/workflows/qa.yml", 2)).toBe("tb-mobile-qa")
  })

  it("ignores a workflow in a known repo that no project deploys with", () => {
    expect(projectIdForWorkflowRun("owner/mobile", ".github/workflows/ci.yml", 3)).toBeNull()
  })

  it("matches the repo case-insensitively", () => {
    expect(projectIdForWorkflowRun("Owner/Streamer", ".github/workflows/release.yml", 4)).toBe("tb-streamer")
  })
})
