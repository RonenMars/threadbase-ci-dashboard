"use client"
import { useForm, Controller, type Resolver } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { WarningCircleIcon, CheckCircleIcon } from "@phosphor-icons/react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select"
import { RefCombobox } from "@/components/ref-combobox"
import { ConfirmSubmitButton } from "@/components/confirm-submit-button"
import { useRefs, useDispatchSubmit } from "@/components/dispatch-shared"
import { mobileIosDispatchSchema, mobileAndroidDispatchSchema } from "@/lib/dispatch-schema"
import type {
  MobileIosDispatchInputs,
  MobileAndroidDispatchInputs,
} from "@/lib/dispatch-schema"

type FormValues = MobileIosDispatchInputs & MobileAndroidDispatchInputs
type MobileDispatchFormProps = Readonly<{
  project: "tb-mobile-ios" | "tb-mobile-android"
}>

export function MobileDispatchForm({ project }: MobileDispatchFormProps): React.JSX.Element {
  const isIos = project === "tb-mobile-ios"
  const { status, errorMessage, runUrl, runLoading, submit } =
    useDispatchSubmit(project)

  const {
    control, handleSubmit, watch, setValue,
    formState: { isSubmitting },
  } = useForm<FormValues>({
    // zod strips the other platform's defaults, so they never reach the API.
    resolver: zodResolver(
      isIos ? mobileIosDispatchSchema : mobileAndroidDispatchSchema
    ) as unknown as Resolver<FormValues>,
    defaultValues: {
      deploy_ref: "",
      target: "testflight",
      android_track: "alpha",
      release_notes: "",
    },
  })

  const { refs, loading: refsLoading } = useRefs(project, (ref) =>
    setValue("deploy_ref", ref, { shouldValidate: true })
  )

  const target = watch("target")

  const showReleaseNotes = isIos && target === "production"

  async function onSubmit(values: FormValues) {
    await submit({
      ...values,
      ...(values.release_notes ? {} : { release_notes: undefined }),
    })
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="min-w-0 space-y-4">
      <div className="min-w-0 space-y-1">
        <Label htmlFor="deploy_ref">Branch / Tag</Label>
        <Controller
          control={control}
          name="deploy_ref"
          render={({ field }) => (
            <RefCombobox
              id="deploy_ref"
              branches={refs.branches}
              tags={refs.tags}
              value={field.value}
              onChange={field.onChange}
              disabled={refsLoading}
              loading={refsLoading}
            />
          )}
        />
      </div>

      {isIos && (
        <div className="min-w-0 space-y-1">
          <Label htmlFor="target">iOS Target</Label>
          <Controller
            control={control}
            name="target"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="target" className="w-full min-w-0 max-w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="testflight">testflight</SelectItem>
                  <SelectItem value="production">production</SelectItem>
                </SelectContent>
              </Select>
            )}
          />
        </div>
      )}

      {!isIos && (
        <div className="min-w-0 space-y-1">
          <Label htmlFor="android_track">Android Track</Label>
          <Controller
            control={control}
            name="android_track"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="android_track" className="w-full min-w-0 max-w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="alpha">alpha</SelectItem>
                  <SelectItem value="internal">internal</SelectItem>
                  <SelectItem value="beta">beta</SelectItem>
                  <SelectItem value="production">production</SelectItem>
                </SelectContent>
              </Select>
            )}
          />
        </div>
      )}

      {showReleaseNotes && (
        <div className="space-y-1">
          <Label htmlFor="release_notes">Release Notes (iOS production)</Label>
          <Controller
            control={control}
            name="release_notes"
            render={({ field }) => (
              <Input
                id="release_notes"
                value={field.value ?? ""}
                onChange={field.onChange}
                placeholder="What's new in this release?"
              />
            )}
          />
        </div>
      )}

      {status === "error" && (
        <p className="flex items-center gap-1.5 text-sm text-destructive">
          <WarningCircleIcon weight="fill" />
          {errorMessage}
        </p>
      )}
      {status === "success" && (
        <p className="flex items-center gap-1.5 text-sm text-green-600">
          <CheckCircleIcon weight="fill" />
          Workflow triggered — check History for progress.
        </p>
      )}

      <ConfirmSubmitButton
        disabled={refsLoading}
        isSubmitting={isSubmitting}
        status={status}
        runUrl={runUrl}
        runLoading={runLoading}
      />
    </form>
  )
}
