"use client";

import { useState, type InputHTMLAttributes } from "react";

// ช่องรหัสผ่านที่กดดูรหัสที่กรอกได้ (ใช้แทน <input type="password"> ทั่วไป)
export default function PasswordInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [show, setShow] = useState(false);
  const { className = "input", ...rest } = props;
  return (
    <div className="relative">
      <input {...rest} type={show ? "text" : "password"} className={`${className} !pr-16`} />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
        aria-pressed={show}
        className="absolute inset-y-0 right-0 w-14 rounded-r-xl text-xs font-medium text-indigo-600 hover:underline"
      >
        {show ? "ซ่อน" : "แสดง"}
      </button>
    </div>
  );
}
