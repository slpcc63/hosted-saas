import type { StaticImageData } from "next/image";
import cadence from "@/components/doxle/icons/cadence.webp";
import sentinel from "@/components/doxle/icons/sentinel.webp";
import handoff from "@/components/doxle/icons/handoff.webp";
import dispatch from "@/components/doxle/icons/dispatch.webp";
import fuse from "@/components/doxle/icons/fuse.webp";
import refract from "@/components/doxle/icons/refract.webp";
import prism from "@/components/doxle/icons/prism.webp";
import cue from "@/components/doxle/icons/cue.webp";
import trace from "@/components/doxle/icons/trace.webp";
import reprise from "@/components/doxle/icons/reprise.webp";
import duke from "@/components/doxle/icons/duke.webp";
import portal from "@/components/doxle/icons/portal.webp";
import gloam from "@/components/doxle/icons/gloam.webp";
import crosshatch from "@/components/doxle/icons/crosshatch.webp";
import { doxleAppSignIn, doxlePilotHref, handoffPrototypeUrl, sentinelDemoHref } from "@/lib/doxle-contact";

// The homepage catalog (decisions Dec 1–3, 2026). Not listed on purpose: Lens, Roster, Tether, Alexa Alarms for Trace, Compass.
export type Platform = "square" | "mac" | "ios" | "android";
export type Product = {
  id: string; name: string; icon?: StaticImageData; // no icon yet: the card shows "Icon to come"
  desc: string; status: string;
  platforms: Platform[]; chips: string[];
  primary?: { label: string; href: string; note?: string }; secondary?: { label: string; href: string };
};

export const extensions: Product[] = [
  { id: "cadence", name: "Cadence", icon: cadence, status: "Pilot starting soon", platforms: ["square"], chips: ["Square", "Web"],
    desc: "Square schedules in every calendar. Each team member gets a private feed of their Square shifts for Apple Calendar, Google Calendar and other calendar apps.",
    primary: { label: "Join the pilot list", href: doxlePilotHref }, secondary: { label: "Sign in", href: doxleAppSignIn } },
  { id: "sentinel", name: "Sentinel", icon: sentinel, status: "Assisted demo", platforms: ["square"], chips: ["Square", "Web"],
    desc: "Catch missed punches before they pile up. Sentinel spots missing clock-ins and clock-outs in Square, asks the employee for their real times by text or email, and sends the answers for review. Square is only updated after approval, and only if you turn that on.",
    primary: { label: "Request a demo", href: sentinelDemoHref }, secondary: { label: "Sign in", href: doxleAppSignIn } },
  { id: "handoff", name: "Handoff", icon: handoff, status: "Interactive prototype", platforms: ["square"], chips: ["Square", "Web"],
    desc: "A closing checklist your crew can follow at the end of every shift. Try the interactive prototype: it uses sample data and changes nothing in Square.",
    primary: { label: "Open prototype", href: handoffPrototypeUrl, note: "Opens the prototype on a separate test address." } }
];

export const apps: Product[] = [
  { id: "dispatch", name: "Dispatch", icon: dispatch, status: "In development", platforms: ["mac"], chips: ["Mac"],
    desc: "Run the Terminal commands and Shortcuts you use most from one launcher in your Dock, with clear, readable results. Comes with ready-made commands for common Mac fixes." },
  { id: "fuse", name: "Fuse", icon: fuse, status: "In development", platforms: ["mac"], chips: ["Mac"],
    desc: "Keep runaway apps in check. Fuse watches memory and CPU use for the Mac apps you choose, warns you when they cross your limits, and can try to quit one before it slows your whole computer down." },
  { id: "refract", name: "Refract", icon: refract, status: "In development", platforms: ["mac"], chips: ["Mac"],
    desc: "Video, in your light. Play, organize and tag your video library on Mac, trim clips, level out audio and convert between formats." },
  { id: "prism", name: "Prism", icon: prism, status: "In development", platforms: ["ios"], chips: ["iPhone"],
    desc: "Track anything in your day with custom questions and scheduled check-ins, then spot patterns in clear charts. Your records are stored on your device." },
  { id: "cue", name: "Cue", icon: cue, status: "In development", platforms: ["ios"], chips: ["iPhone"],
    desc: "Know what to do next and what can wait. Cue weighs your real commitments and how long things take, so you can decide what fits before you head out." },
  { id: "trace", name: "Trace", icon: trace, status: "In development", platforms: ["ios"], chips: ["iPhone", "iPad"],
    desc: "Your work shifts, in your calendar. Trace turns a posted schedule PDF and Square schedule-update emails into calendar events you review first, with optional wake-up alarms. The iPad app also runs on Mac." },
  { id: "reprise", name: "Reprise", icon: reprise, status: "In development", platforms: ["ios"], chips: ["iPhone"],
    desc: "Hear it again. A personal iPhone app that turns voice recordings into searchable conversations, with speaker recognition, editable conversation markers, clear transcripts and adjustable audio enhancement that keeps the feeling of the room." },
  { id: "duke", name: "Duke", icon: duke, status: "Early planning", platforms: ["ios"], chips: ["iPhone"],
    desc: "A personal AI companion that remembers what matters. Duke helps with everyday tasks, picks up where your conversations left off, and keeps your insights in a memory record you own and can take with you." },
  { id: "portal", name: "Portal", icon: portal, status: "Early planning", platforms: ["ios", "mac", "android"], chips: ["iPhone", "Mac", "Android", "Windows (later)"],
    desc: "AI made simple, on the device you already have. Portal gives you an easy way to use AI without technical know-how, the newest hardware or a fast connection." }
];

// The Doxle Creation Suite (Shannon, Dec 28, 2026). Hearth, the service behind it, is not listed: it is not a product people use directly.
export const creationSuite: Product[] = [
  { id: "gloam", name: "Gloam", icon: gloam, status: "In development", platforms: ["mac"], chips: ["Mac"],
    desc: "Make your own video game. Plan the story, create the characters, build the maps and set the rules, then play it. Use AI for ideas and pictures, or leave it off. For adults 18 and over." },
  { id: "crosshatch", name: "Crosshatch", icon: crosshatch, status: "In development", platforms: ["mac"], chips: ["Mac"],
    desc: "Make your own comic book. Take a story from plan to script to finished pages, keep track of how every character and place should look, and approve each page before it goes into the issue." }
];

export const heroIcons = [cue, cadence, prism, sentinel, refract, trace];

export const faq = [
  { q: "Does Doxle replace Square?", a: "No. The extensions connect to your Square account and work alongside it. Schedules and time cards stay in Square." },
  { q: "Do my employees need an account?", a: "No. Employees use a private link or text message. Only owners and managers sign in." },
  { q: "Which calendars work with Cadence?", a: "Any calendar app that can subscribe to a calendar feed, including Apple Calendar and Google Calendar." },
  { q: "Can I sign up today?", a: "Not self-serve yet. Our first Square business is lined up, and we're keeping a short list for what comes next. Tell us about your team and we'll reach out when there's room." }
];
