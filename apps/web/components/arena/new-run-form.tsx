"use client"

import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"
import { PlayIcon } from "lucide-react"
import { useActionState, useState } from "react"

import { startRun, type StartState } from "@/app/actions"

const SELECT =
  "border-input bg-background h-9 w-full rounded-md border px-3 text-sm shadow-xs"

/** Hours a live run may last before it stops by itself. */
const DURATIONS = [1, 4, 8, 12, 24, 48]

/** The parameters of a new run. Random and Buy & hold always join as baselines. */
export function NewRunForm({
  models,
  intervals,
}: {
  models: string[]
  intervals: readonly string[]
}) {
  const [state, action, pending] = useActionState<StartState, FormData>(
    startRun,
    {
      error: null,
    }
  )
  const [mode, setMode] = useState<"live" | "replay">("live")

  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        <Field label="Name" className="lg:col-span-2">
          <Input name="name" placeholder="optional" maxLength={80} />
        </Field>
        <Field label="Mode">
          <select
            name="mode"
            className={SELECT}
            value={mode}
            onChange={(e) => setMode(e.target.value as "live" | "replay")}
          >
            <option value="live">Live</option>
            <option value="replay">Replay</option>
          </select>
        </Field>
        <Field label="Candle">
          <select name="interval" className={SELECT} defaultValue="1m">
            {intervals.map((interval) => (
              <option key={interval} value={interval}>
                {interval}
              </option>
            ))}
          </select>
        </Field>
        {mode === "replay" ? (
          <Field label="Ticks">
            <Input
              name="ticks"
              type="number"
              min={1}
              max={900}
              placeholder="120"
              defaultValue={120}
            />
          </Field>
        ) : (
          <Field label="Duration">
            <select name="hours" className={SELECT} defaultValue="">
              <option value="">Until stopped</option>
              {DURATIONS.map((hours) => (
                <option key={hours} value={hours}>
                  {hours} h
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Starting cash ($)">
          <Input
            name="startingCash"
            type="number"
            min={100}
            step={100}
            defaultValue={10000}
          />
        </Field>
        <Field label="Fee per trade (%)">
          <Input
            name="feePct"
            type="number"
            min={0}
            max={5}
            step={0.01}
            defaultValue={0.1}
          />
        </Field>
        {mode === "replay" && (
          <Field label="Window ends (Paris time)" className="lg:col-span-2">
            <Input name="end" type="datetime-local" />
          </Field>
        )}
        <Field label="Random seed">
          <Input name="seed" type="number" min={0} placeholder="drawn" />
        </Field>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">
          LLM agents: each model trades twice, naked and skilled
        </legend>
        {models.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Ollama does not answer: only the baselines will trade.
          </p>
        ) : (
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {models.map((model) => (
              <label key={model} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="models"
                  value={model}
                  defaultChecked={model === "nemotron-3.5-lightning"}
                  className="size-4"
                />
                {model}
              </label>
            ))}
          </div>
        )}
      </fieldset>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          <PlayIcon /> {pending ? "Starting…" : "Start run"}
        </Button>
        {state.error && (
          <p className="text-sm text-destructive">{state.error}</p>
        )}
      </div>
    </form>
  )
}

function Field({
  label,
  className,
  children,
}: {
  label: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${className ?? ""}`}>
      <Label>{label}</Label>
      {children}
    </div>
  )
}
