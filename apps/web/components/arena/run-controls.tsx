"use client"

import { Button } from "@workspace/ui/components/button"
import { PauseIcon, PlayIcon, SquareIcon, Trash2Icon } from "lucide-react"
import { useTransition } from "react"

import { deleteRun, pauseRun, resumeRun, stopRun } from "@/app/actions"

type Status = "running" | "paused" | "done" | "failed"

/** Pause, resume, stop and delete one run. */
export function RunControls({
  runId,
  status,
  workerAlive,
}: {
  runId: string
  status: Status
  workerAlive: boolean
}) {
  const [pending, start] = useTransition()
  const act = (action: (id: string) => Promise<void>) => () =>
    start(() => action(runId))

  return (
    <div className="flex flex-wrap items-center gap-2">
      {status === "running" && (
        <Button
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={act(pauseRun)}
        >
          <PauseIcon /> Pause
        </Button>
      )}
      {(status !== "running" || !workerAlive) && (
        <Button size="sm" disabled={pending} onClick={act(resumeRun)}>
          <PlayIcon />{" "}
          {status === "running"
            ? "Restart worker"
            : status === "paused"
              ? "Resume"
              : "Continue"}
        </Button>
      )}
      {(status === "running" || status === "paused") && (
        <Button
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={act(stopRun)}
        >
          <SquareIcon /> Stop
        </Button>
      )}
      {status !== "running" && (
        <Button
          size="sm"
          variant="ghost"
          disabled={pending}
          onClick={() => {
            if (confirm("Delete this run and all its trades?")) act(deleteRun)()
          }}
        >
          <Trash2Icon /> Delete
        </Button>
      )}
    </div>
  )
}
