"use client";
import { useRef, useState } from "react";
import { contactPhoneParts, phoneCountries } from "@/domain/contact-phone";
import type { CountryCode } from "libphonenumber-js/min";

// Native labeled controls retain keyboard/mobile support and let users paste a full international number.
export function ContactPhone({
  id,
  name,
  value,
  required = false,
  hintId,
}: {
  id: string;
  name: string;
  value?: string;
  required?: boolean;
  hintId?: string;
}) {
  const initial = contactPhoneParts(value);
  const [country, setCountry] = useState<CountryCode>(initial.country);
  const [national, setNational] = useState(initial.national);
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="contact-phone">
      <div className="field">
        <label htmlFor={`${id}-country`}>Phone country code</label>
        <select
          id={`${id}-country`}
          name={`${name}Country`}
          value={country}
          autoComplete="tel-country-code"
          onChange={(event) => {
            input.current?.setCustomValidity("");
            setCountry(event.target.value as CountryCode);
          }}
        >
          {phoneCountries.map((item) => (
            <option key={item.code} value={item.code}>
              {item.name} (+{item.callingCode})
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor={id}>
          Cell phone number <span className="muted">(optional)</span>
        </label>
        <input
          ref={input}
          id={id}
          name={name}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          value={national}
          required={required}
          maxLength={40}
          aria-describedby={hintId}
          onChange={(event) => {
            event.target.setCustomValidity("");
            setNational(event.target.value);
          }}
          onBlur={() => {
            if (national.trim().startsWith("+")) {
              const parts = contactPhoneParts(national.trim());
              setCountry(parts.country);
              setNational(parts.national);
            }
          }}
        />
      </div>
    </div>
  );
}
