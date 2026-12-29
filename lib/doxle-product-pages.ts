import type { ProductPageData, Shot } from "@/components/doxle/product-page";
import cadenceIcon from "@/components/doxle/icons/cadence.webp";
import sentinelIcon from "@/components/doxle/icons/sentinel.webp";
import handoffIcon from "@/components/doxle/icons/handoff.webp";
import cadenceTeamLight from "@/components/doxle/shots/cadence-team-light.webp";
import cadenceTeamDark from "@/components/doxle/shots/cadence-team-dark.webp";
import cadenceSetup from "@/components/doxle/shots/cadence-setup-light.webp";
import cadenceCalendarLight from "@/components/doxle/shots/cadence-calendar-light.webp";
import cadenceCalendarDark from "@/components/doxle/shots/cadence-calendar-dark.webp";
import sentinelInboxLight from "@/components/doxle/shots/sentinel-inbox-light.webp";
import sentinelInboxDark from "@/components/doxle/shots/sentinel-inbox-dark.webp";
import sentinelReviewLight from "@/components/doxle/shots/sentinel-review-light.webp";
import sentinelReviewDark from "@/components/doxle/shots/sentinel-review-dark.webp";
import sentinelResponse from "@/components/doxle/shots/sentinel-response-light.webp";
import handoffChecklistLight from "@/components/doxle/shots/handoff-checklist-light.webp";
import handoffChecklistDark from "@/components/doxle/shots/handoff-checklist-dark.webp";
import handoffSetupLight from "@/components/doxle/shots/handoff-setup-light.webp";
import handoffSetupDark from "@/components/doxle/shots/handoff-setup-dark.webp";
import handoffRegisterLight from "@/components/doxle/shots/handoff-register-light.webp";
import handoffRegisterDark from "@/components/doxle/shots/handoff-register-dark.webp";
import { doxlePilotHref, sentinelDemoHref } from "@/lib/doxle-contact";

// Screens are the real app running on sample data (captured Dec 28, 2026). Taglines are Shannon's final list (Dec 8, 2026).
const checklist: Shot = { light: handoffChecklistLight, dark: handoffChecklistDark, kind: "phone",
  alt: "Handoff checklist on a phone for the mid shift: a note left by the morning shift, finished items under Settle in, and Afternoon reset marked as happening now.",
  caption: "Jamie’s checklist partway through the mid shift." };

export const cadencePage: ProductPageData = {
  id: "cadence", name: "Cadence", icon: cadenceIcon, status: "Pilot starting soon",
  tagline: "Keep your calendars in step.",
  lead: "Cadence puts each person’s published Square shifts in the calendar they already check. You keep scheduling in Square, and nobody retypes a shift.",
  metaTitle: "Cadence: Square schedules in Apple and Google Calendar | Doxle",
  metaDescription: "Give each team member a private calendar feed of their published Square shifts for Apple Calendar, Google Calendar and other calendar apps. No employee account needed.",
  primary: { label: "Join the pilot list", href: doxlePilotHref }, showSignIn: true,
  hero: { light: cadenceCalendarLight, dark: cadenceCalendarDark, kind: "screen",
    alt: "A week in a calendar showing Jamie Rivera’s shifts as a barista, with times and who else is working.",
    caption: "Jamie’s Cadence feed, opened in a web calendar. Each calendar app has its own look." },
  steps: [
    { title: "Connect Square and pick your team", text: "A manager connects the business’s Square account. Cadence lists the team and creates a private calendar for each person you choose.",
      shot: { light: cadenceTeamLight, dark: cadenceTeamDark, kind: "screen", alt: "Cadence team page listing six people with their upcoming shifts and whether each calendar is live, paused or not created yet.", caption: "The manager’s view: who has a calendar, and who still needs one." } },
    { title: "Each person adds it once", text: "They get a private setup page by email, or you share the link yourself. Apple Calendar takes one tap. Google Calendar needs a computer the first time, and the page explains how.",
      shot: { light: cadenceSetup, kind: "phone", alt: "The employee setup page on a phone, with a button to add the schedule to Apple Calendar.", caption: "What an employee sees. No account or sign-in." } },
    { title: "Publish in Square as usual", text: "New and changed shifts reach their calendar on its own schedule. How quickly depends on the calendar app, so for last-minute changes, still tell the person." }
  ],
  features: [
    { title: "Published shifts only", text: "Drafts stay hidden until you publish them in Square." },
    { title: "Who’s on with you", text: "Each shift shows the time, the location, the job and who else is working." },
    { title: "Two months ahead", text: "The feed covers the past week and about the next two months." },
    { title: "Pause or replace a link", text: "Turn off one person’s calendar, or give them a new private link, at any time." },
    { title: "Read-only", text: "Cadence never changes your schedule in Square." },
    { title: "Works with most calendar apps", text: "Apple Calendar, Google Calendar and any app that can subscribe to a calendar feed." }
  ],
  needs: ["A Square account with your team’s schedule published in it.", "A Doxle sign-in for the owner or manager.", "For employees, any calendar app that can subscribe to a feed. They don’t need a Doxle account."],
  data: ["Cadence reads your team list and published shifts from Square.", "Anyone who has a person’s private link can see that schedule, so links shouldn’t be forwarded.", "Calendar apps keep their own copy, so shifts already downloaded can stay there after you pause a feed."],
  faq: [
    { q: "Do my employees need an account?", a: "No. They open a private link and add the calendar. Only owners and managers sign in." },
    { q: "How soon does a schedule change show up?", a: "It depends on the calendar app, because each one decides how often to check for updates. Changes aren’t instant." },
    { q: "Can Cadence change shifts in Square?", a: "No. It only reads the schedule you publish." },
    { q: "How much does it cost?", a: "Pricing isn’t set yet. We’ll agree it with you before anything is charged." }
  ],
  closing: { title: "Want your team’s shifts in their calendars?", text: "We’re starting with a small group of Square businesses. Tell us your business and team size, and we’ll be in touch when there’s room." }
};

export const sentinelPage: ProductPageData = {
  id: "sentinel", name: "Sentinel", icon: sentinelIcon, status: "Assisted demo",
  tagline: "Catch missed punches before they add up.",
  lead: "When someone forgets to clock in or out, Sentinel asks them for their real times and brings the answer to you. It helps people get paid for the hours they worked, without you chasing them before payroll.",
  metaTitle: "Sentinel: fix missed clock-ins and clock-outs in Square | Doxle",
  metaDescription: "Sentinel spots missing clock-ins and clock-outs in Square, asks the employee for their real times, and sends the answer to a manager to approve.",
  primary: { label: "Request a demo", href: sentinelDemoHref }, showSignIn: true,
  hero: { light: sentinelInboxLight, dark: sentinelInboxDark, kind: "screen",
    alt: "Sentinel inbox with three answers waiting for review, each showing the employee, the day and the times they reported.",
    caption: "The manager’s inbox: every answer in one place." },
  steps: [
    { title: "Sentinel spots the gap", text: "It compares your published schedule with the timecards in Square. If a clock-in or clock-out is still missing after the wait time you set, it follows up." },
    { title: "The employee gives their real times", text: "They open a private link from an email, say whether they worked, and fill in the times. They can add a note, and they don’t need an account.",
      shot: { light: sentinelResponse, kind: "phone", alt: "The employee’s page on a phone, filled in with a time in, a time out and a short note about forgetting to clock out.", caption: "What the employee sees." } },
    { title: "You review it", text: "Approve the times, correct them or reject them. If you turn on Square updates, approved times can be added to the timecard for you.",
      shot: { light: sentinelReviewLight, dark: sentinelReviewDark, kind: "screen", alt: "A manager reviewing one answer, with the employee’s note, editable times, and Approve and Reject buttons.", caption: "Reviewing one answer, with the employee’s note." } }
  ],
  features: [
    { title: "Asks the same day", text: "The question goes out while the shift is still fresh in mind." },
    { title: "Weekly catch-up", text: "One email lists anything a person still hasn’t confirmed." },
    { title: "Reminders", text: "See who hasn’t answered and send a reminder from the same page." },
    { title: "You decide about Square", text: "Square updates are off until you turn them on. Anything unusual still waits for you." },
    { title: "A full record", text: "Sentinel keeps the original answer and the manager’s decision, and you can export them." },
    { title: "Texts, when they’re ready", text: "Email works today. Optional text messages are planned, only for people who agree to them." }
  ],
  needs: ["A Square account where your team is scheduled and clocks in.", "A Doxle sign-in for the owner or manager.", "An email address for each employee. They don’t need a Doxle account."],
  data: ["Sentinel uses employee names, work emails, schedules, timecards and the answers people send.", "Mobile numbers are optional. They’re never sold or shared for marketing.", "Response links are private, and they expire."],
  faq: [
    { q: "Will it change our timecards without asking?", a: "Not unless you turn on Square updates. Until then a manager reviews every answer and Square stays as it is." },
    { q: "Do employees need an account or an app?", a: "No. They answer from a private link in their email." },
    { q: "Is this for watching my staff?", a: "No. Sentinel only looks at scheduled shifts and timecards. It exists so a forgotten punch doesn’t cost someone their pay." },
    { q: "How much does it cost?", a: "Demos are set up with us, and we’ll agree pricing with you before anything is charged." }
  ],
  closing: { title: "See it with your own team in mind", text: "Tell us how your team clocks in today. We’ll walk you through Sentinel and answer your questions." }
};

export const handoffPage: ProductPageData = {
  id: "handoff", name: "Handoff", icon: handoffIcon, status: "In development",
  tagline: "Leave the next shift ready.",
  lead: "Handoff gives each shift its own checklist, split into parts of the day. People check things off as they go, and leave a note when something has to wait, so the next crew walks in knowing where things stand.",
  metaTitle: "Handoff: shift checklists and notes for the next crew | Doxle",
  metaDescription: "Shift checklists for teams on Square. Group tasks by part of the shift, check them off as you go, and leave notes for the next crew.",
  primary: { label: "Join the pilot list", href: doxlePilotHref }, showSignIn: false,
  hero: checklist,
  steps: [
    { title: "Set up your shifts", text: "Add up to three shifts and split each one into parts, like “Settle in” or “Afternoon reset”. Give each part its tasks and pick the days they apply.",
      shot: { light: handoffSetupLight, dark: handoffSetupDark, kind: "screen", alt: "Handoff setup page for a mid shift, with two parts of the shift and the tasks in each.", caption: "Setting up a mid shift. Every name, time and task is yours to choose." } },
    { title: "Check things off through the day", text: "The part of the shift that’s happening now stands out, so tasks get done when they matter. If someone can’t get to something, they leave a short note. Some tasks open a form, like counting the register.",
      shot: { light: handoffRegisterLight, dark: handoffRegisterDark, kind: "phone", alt: "Register count form on a phone, with the number of each bill entered and the dollars added up beside it.", caption: "Counting the register: enter how many, and Handoff does the math." } },
    { title: "Pass it on", text: "The next person sees the notes left for them at the top of their own checklist: what’s out, what’s waiting and what to expect." }
  ],
  features: [
    { title: "Grouped by part of the shift", text: "A few tasks at a time, in the order the day happens." },
    { title: "Notes for the next crew", text: "“Large lids are out. More arrive Tuesday.” No more finding out the hard way." },
    { title: "Only on the right days", text: "Recycling on Mondays and Thursdays shows up on Mondays and Thursdays." },
    { title: "Reminders without a checkbox", text: "Add a line people should read, with nothing to tick." },
    { title: "Register count built in", text: "Enter how many of each bill and coin. Handoff adds it up and compares it with your sales." },
    { title: "Made for phones", text: "Big checkboxes and plain words, for people on their feet." }
  ],
  building: { title: "What we’re building next", items: ["Staff sign-in on their own phones, with a one-time code.", "Opening the right checklist from a person’s Square clock-in.", "A manager’s view of the day: what’s done, the notes and the register count."] },
  needs: ["A Square account for your business.", "A phone with a web browser for each person on shift.", "Handoff isn’t open to customers yet. The pilot list is the way in."],
  data: ["The screens on this page use sample data.", "Handoff will keep your checklists, who checked what off, and the notes people leave.", "We’ll update the Privacy Policy with the details before Handoff opens to customers."],
  faq: [
    { q: "Is this an opening or closing checklist?", a: "It works for any shift. You choose the shifts, the parts of each one and the tasks." },
    { q: "What if someone can’t finish an item?", a: "They tap “Couldn’t get to it?” and leave a note. The next person sees it on their checklist." },
    { q: "When can we use it?", a: "Handoff is still being built. Join the pilot list and we’ll contact you when there’s room." },
    { q: "How much will it cost?", a: "Pricing isn’t set yet. We’ll agree it with you before anything is charged." }
  ],
  closing: { title: "Help shape Handoff", text: "Tell us how your team passes one shift to the next. We’re looking for a small group of Square businesses to start with." }
};
