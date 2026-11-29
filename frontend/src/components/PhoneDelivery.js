"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { RotateCcw } from "lucide-react";

export default function PhoneDelivery({ pairing, transfer }) {
  const [state, setState] = useState("sending");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setState("sending");
    async function send() {
      for (let retry = 0; retry < 3 && active; retry++) {
        try {
          const result = await api(`device-sessions/${pairing.id}/deliver`, { method: "POST", management: transfer.management_token, headers: { "X-Pairing-Token": pairing.token }, body: { transfer_id: transfer.data.id } });
          if (result?.state !== "delivered") throw new Error("The server could not confirm delivery to your PC. Please retry.");
          if (active) setState("sent");
          return;
        } catch (error) {
          if (!active) return;
          if (retry < 2 && (!error.status || error.status >= 500 || error.status === 429)) {
            await new Promise((resolve) => setTimeout(resolve, 1000 * (retry + 1)));
          } else {
            setError(error.status === 410 ? "The phone-to-PC connection expired. Your files are uploaded; use the share link below, or scan a new PC QR code to send an existing transfer." : error.message);
            setState("error");
            return;
          }
        }
      }
    }
    send();
    return () => { active = false; };
  }, [pairing.id, pairing.token, transfer.data.id, transfer.management_token, attempt]);
  return <div role={state === "error" ? "alert" : "status"} className="my-3 rounded-lg bg-violet-50 p-3 text-left text-sm dark:bg-violet-950/50">
    <strong className="block">{state === "sent" ? "Sent to your PC" : state === "sending" ? "Sending the transfer to your PC…" : "Your files are uploaded"}</strong>
    <p className="mt-1">{state === "sent" ? "Your PC will open the file list automatically. If you added a password, enter it on your PC." : state === "sending" ? "Keep the receiving page open on your PC." : error}</p>
    {state === "error" && <button type="button" onClick={() => setAttempt((value) => value + 1)} className="mt-2 inline-flex items-center gap-2 font-semibold text-violet-700 underline dark:text-violet-300"><RotateCcw size={16} aria-hidden="true" />Retry sending to PC</button>}
  </div>;
}
