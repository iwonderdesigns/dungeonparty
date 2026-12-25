import { useId, type ComponentProps } from "react";

export function Field({
  label,
  help,
  error,
  ...props
}: ComponentProps<"input"> & { label: string; help?: string; error?: string }) {
  const id = useId();
  return (
    <div className="form-field">
      <label>
        {label}
        <input
          {...props}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || help ? id : props["aria-describedby"]}
        />
      </label>
      {error ? (
        <span id={id} role="alert">
          {error}
        </span>
      ) : (
        help && <span id={id}>{help}</span>
      )}
    </div>
  );
}

export function CredentialFields({
  staff = false,
  mode = "Sign in",
}: {
  staff?: boolean;
  mode?: string;
}) {
  return (
    <div className="credentials">
      {mode !== "Set password" && (
        <Field
          label={staff ? "Staff email" : "Email"}
          required
          type="email"
          name="email"
          autoComplete="username"
          spellCheck={false}
        />
      )}
      {mode !== "Forgot password" && (
        <Field
          label="Password"
          required
          type="password"
          name="password"
          minLength={staff || mode === "Sign in" ? undefined : 8}
          autoComplete={
            mode === "Sign in" ? "current-password" : "new-password"
          }
        />
      )}
    </div>
  );
}
