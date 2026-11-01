"use client";

import { useEffect, useRef, useState } from "react";
import { birthDateDigits, birthDateIso } from "../domain/birth-date";

// One eight-digit text field avoids native date-picker dropdowns while preserving accessible browser validation.
export function BirthDateInput({
  id,
  value,
  onChange,
  required = false,
  name,
}: {
  id: string;
  value: string;
  onChange: (digits: string) => void;
  required?: boolean;
  name?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    try {
      birthDateIso(value);
      input.current?.setCustomValidity("");
    } catch (error) {
      input.current?.setCustomValidity((error as Error).message);
    }
  }, [value]);
  return (
    <>
      <input
        ref={input}
        id={id}
        name={name}
        type="text"
        inputMode="numeric"
        autoComplete="bday"
        placeholder="MMDDYYYY"
        value={value}
        minLength={8}
        maxLength={8}
        pattern="[0-9]{8}"
        required={required}
        aria-describedby={`${id}-format`}
        onChange={(event) =>
          onChange(event.target.value.replace(/[^0-9]/g, "").slice(0, 8))
        }
        onPaste={(event) => {
          // Normalize a copied formatted date before the browser truncates its separators at maxLength.
          event.preventDefault();
          const field = event.currentTarget,
            start = field.selectionStart ?? value.length,
            end = field.selectionEnd ?? start;
          const pasted = event.clipboardData
            .getData("text")
            .replace(/[^0-9]/g, "");
          onChange(
            (value.slice(0, start) + pasted + value.slice(end)).slice(0, 8),
          );
        }}
      />
      <small id={`${id}-format`}>
        MMDDYYYY · 8 numbers, for example 07041990 for July 4, 1990.
      </small>
    </>
  );
}

// Account forms own their draft locally; their shared submit adapter converts the named value to ISO.
export function BirthDateField({
  id,
  name,
  value = "",
  required = false,
}: {
  id: string;
  name: string;
  value?: string;
  required?: boolean;
}) {
  const [digits, setDigits] = useState(() => birthDateDigits(value));
  return (
    <BirthDateInput
      id={id}
      name={name}
      value={digits}
      onChange={setDigits}
      required={required}
    />
  );
}
