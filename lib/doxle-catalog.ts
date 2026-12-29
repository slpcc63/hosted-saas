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
import { doxleAppSignIn, doxlePilotHref, handoffPrototypeUrl, sentinelDemoHref } from "@/lib/doxle-contact";

// The homepage catalog (decisions Dec 1–3, 2026). Not listed on purpose: Lens, Roster, Tether, Alexa Alarms for Trace, Compass.
export type Platform = "square" | "mac" | "ios" | "android";
export type Product = {
  id: string; name: string; icon?: StaticImageData; // no icon yet: the card shows "Icon to come"
  tagline: string; // short line under the name
  desc: string; status: string;
  platforms: Platform[]; chips: string[];
  primary?: { label: string; href: string; note?: string }; secondary?: { label: string; href: string };
};

export const extensions: Product[] = [
  { id: "cadence", name: "Cadence", icon: cadence, status: "Pilot starting soon", platforms: ["square"], chips: ["Square", "Web"],
    tagline: "Keep your calendars in step.",
    desc: "Each team member gets a private feed of their Square shifts for Apple Calendar, Google Calendar and other calendar apps.",
    primary: { label: "Join the pilot list", href: doxlePilotHref }, secondary: { label: "Sign in", href: doxleAppSignIn } },
  { id: "sentinel", name: "Sentinel", icon: sentinel, status: "Assisted demo", platforms: ["square"], chips: ["Square", "Web"],
    tagline: "Catch missed punches before they add up.",
    desc: "Sentinel spots missing clock-ins and clock-outs in Square, asks the employee for their real times by text or email, and sends the answers for review. Square is only updated after approval, and only if you turn that on.",
    primary: { label: "Request a demo", href: sentinelDemoHref }, secondary: { label: "Sign in", href: doxleAppSignIn } },
  { id: "handoff", name: "Handoff", icon: handoff, status: "Interactive prototype", platforms: ["square"], chips: ["Square", "Web"],
    tagline: "Leave the next shift ready.",
    desc: "Helps teams complete every shift’s tasks and set each other up for success. Try the interactive prototype: it uses sample data and changes nothing in Square.",
    primary: { label: "Open prototype", href: handoffPrototypeUrl, note: "Opens the prototype on a separate test address." } }
];

export const apps: Product[] = [
  { id: "dispatch", name: "Dispatch", icon: dispatch, status: "In development", platforms: ["mac"], chips: ["Mac"],
    tagline: "Less typing. More doing.",
    desc: "Run the Terminal commands and Shortcuts you use most from one launcher in your Dock, with clear, readable results. Comes with ready-made commands for common Mac fixes." },
  { id: "fuse", name: "Fuse", icon: fuse, status: "In development", platforms: ["mac"], chips: ["Mac"],
    tagline: "Keep runaway apps in check.",
    desc: "Fuse watches memory and CPU use for the Mac apps you choose, warns you when they cross your limits, and can try to quit one before it slows your whole computer down." },
  { id: "refract", name: "Refract", icon: refract, status: "In development", platforms: ["mac"], chips: ["Mac"],
    tagline: "Video, in your light.",
    desc: "Play, organize and tag your video library on Mac, trim clips, level out audio and convert between formats." },
  { id: "prism", name: "Prism", icon: prism, status: "In development", platforms: ["ios"], chips: ["iPhone"],
    tagline: "See the patterns that shape your days.",
    desc: "Track anything in your day with custom questions and scheduled check-ins, then spot patterns in clear charts. Your records are stored on your device." },
  { id: "cue", name: "Cue", icon: cue, status: "In development", platforms: ["ios"], chips: ["iPhone"],
    tagline: "Your next move, made clear.",
    desc: "Cue weighs your real commitments and how long things take, so you can decide what fits before you head out." },
  { id: "trace", name: "Trace", icon: trace, status: "In development", platforms: ["ios"], chips: ["iPhone", "iPad"],
    tagline: "Your schedule, without the retyping.",
    desc: "Trace turns a posted schedule PDF and Square schedule-update emails into calendar events you review first, with optional wake-up alarms. The iPad app also runs on Mac." },
  { id: "reprise", name: "Reprise", icon: reprise, status: "In development", platforms: ["ios"], chips: ["iPhone"],
    tagline: "Hear it again.",
    desc: "A personal iPhone app that turns voice recordings into searchable conversations, with speaker recognition, editable conversation markers, clear transcripts and adjustable audio enhancement that keeps the feeling of the room." },
  { id: "duke", name: "Duke", icon: duke, status: "Early planning", platforms: ["ios"], chips: ["iPhone"],
    tagline: "A little company for everyday life.",
    desc: "A personal AI companion that remembers what matters. Duke helps with everyday tasks, picks up where your conversations left off, and keeps your insights in a memory record you own and can take with you." },
  { id: "portal", name: "Portal", icon: portal, status: "Early planning", platforms: ["ios", "mac", "android"], chips: ["iPhone", "Mac", "Android", "Windows (later)"],
    tagline: "Older device. New possibilities.",
    desc: "Portal gives you an easy way to use AI without technical know-how, the newest hardware or a fast connection." }
];

export const heroIcons = [cue, cadence, prism, sentinel, refract, trace];

export const faq = [
  { q: "Does Doxle replace Square?", a: "No. The extensions connect to your Square account and work alongside it. Schedules and time cards stay in Square." },
  { q: "Do my employees need an account?", a: "No. Employees use a private link or text message. Only owners and managers sign in." },
  { q: "Which calendars work with Cadence?", a: "Any calendar app that can subscribe to a calendar feed, including Apple Calendar and Google Calendar." },
  { q: "Can I sign up today?", a: "Not self-serve yet. Our first Square business is lined up, and we're keeping a short list for what comes next. Tell us about your team and we'll reach out when there's room." }
];
