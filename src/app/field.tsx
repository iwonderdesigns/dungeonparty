import { useId, type ComponentProps, type ReactNode } from "react";
import { Dropdown } from "./dropdown";

type Labels = { label: string; help?: string; error?: string };

function Labeled({
  id,
  label,
  help,
  error,
  children,
}: Labels & { id: string; children: ReactNode }) {
  return (
    <div className="form-field">
      <label>
        {label}
        {children}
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

export function Field({
  label,
  help,
  error,
  ...props
}: ComponentProps<"input"> & Labels) {
  const id = useId();
  return (
    <Labeled id={id} label={label} help={help} error={error}>
      <input
        {...props}
        aria-invalid={error ? true : props["aria-invalid"]}
        aria-describedby={error || help ? id : props["aria-describedby"]}
      />
    </Labeled>
  );
}

export function SelectField({
  label,
  help,
  error,
  ...props
}: ComponentProps<"select"> & Labels) {
  const id = useId();
  return (
    <Labeled id={id} label={label} help={help} error={error}>
      <Dropdown
        {...props}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || help ? id : props["aria-describedby"]}
      />
    </Labeled>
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
