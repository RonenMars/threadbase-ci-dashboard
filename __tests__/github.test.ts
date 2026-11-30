import { describe, it, expect } from "vitest"
import { mobileIosDispatchSchema, mobileAndroidDispatchSchema } from "@/lib/dispatch-schema"

describe("mobileIosDispatchSchema", () => {
  const valid = { deploy_ref: "main", target: "testflight" as const }

  it("accepts valid minimal input", () => {
    expect(() => mobileIosDispatchSchema.parse(valid)).not.toThrow()
  })

  it("accepts optional release_notes", () => {
    expect(() =>
      mobileIosDispatchSchema.parse({ ...valid, release_notes: "v1.2 update" })
    ).not.toThrow()
  })

  it("rejects empty deploy_ref", () => {
    expect(() => mobileIosDispatchSchema.parse({ ...valid, deploy_ref: "" })).toThrow()
  })

  it("rejects invalid target", () => {
    expect(() => mobileIosDispatchSchema.parse({ ...valid, target: "appstore" })).toThrow()
  })
})

describe("mobileAndroidDispatchSchema", () => {
  const valid = { deploy_ref: "main", android_track: "alpha" as const }

  it("accepts valid input", () => {
    expect(() => mobileAndroidDispatchSchema.parse(valid)).not.toThrow()
  })

  it("rejects invalid android_track", () => {
    expect(() =>
      mobileAndroidDispatchSchema.parse({ ...valid, android_track: "staging" })
    ).toThrow()
  })
})
