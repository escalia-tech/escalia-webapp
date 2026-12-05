"use client";

import { type FormEvent, startTransition, useEffect, useRef } from "react";

/**
 * Submits a `useActionState` form without React's automatic reset (UX audit PR-4): after a refusal the person still
 * sees what they typed and only fixes the wrong field. The form is cleared only when `done(state)` says it succeeded.
 */
export function useKeptForm<S>(action: (data: FormData) => void, state: S, done: (state: S) => boolean = () => false) {
  const ref = useRef<HTMLFormElement>(null);
  const succeeded = done(state);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new successful state clears the form again.
  useEffect(() => {
    if (succeeded) ref.current?.reset();
  }, [succeeded, state]);
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const data = submitter ? new FormData(event.currentTarget, submitter) : new FormData(event.currentTarget);
    startTransition(() => action(data));
  };
  return { ref, onSubmit };
}
