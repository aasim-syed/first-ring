"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PhoneCall, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function StartShift() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);

  async function start(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/shift", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: phone.replace(/[\s()-]/g, "") }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong");
      toast.success("Shift started. Your phone is about to ring.");
      router.push(`/shift/${data.shiftId}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't start shift");
      setLoading(false);
    }
  }

  return (
    <form onSubmit={start} className="flex max-w-md flex-col gap-2">
      <Label htmlFor="phone" className="text-muted-foreground">Your phone number</Label>
      <div className="flex gap-2">
        <Input
          id="phone"
          type="tel"
          inputMode="tel"
          placeholder="+1 415 555 0123"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="h-11 font-mono"
          required
        />
        <Button type="submit" size="lg" className="h-11 px-4" disabled={loading}>
          {loading ? <Loader2 className="animate-spin" /> : <PhoneCall />}
          Start shift
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">3 calls · about 2 minutes each · we text you a debrief after each one.</p>
    </form>
  );
}
