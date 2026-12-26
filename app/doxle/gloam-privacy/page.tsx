import type { Metadata } from "next";
import { doxleIcons } from "@/lib/doxle-meta";
import { DoxleLegalShell, doxleLegalStyles as s } from "@/components/doxle/doxle-legal-shell";
import { doxleSiteOrigin } from "@/lib/doxle-contact";

// Served only on www.doxleapps.com/gloam/privacy (see scripts/build-public-site.mjs).
// Wording supplied by Shannon on December 26, 2026. Publish changes to it only as he words them.
export const metadata: Metadata = {
  title: "Gloam privacy policy",
  description: "Gloam privacy policy",
  alternates: { canonical: `${doxleSiteOrigin}/gloam/privacy` },
  icons: doxleIcons
};

export default function GloamPrivacyPage() {
  return <DoxleLegalShell>
    <h1>Gloam privacy policy</h1>
    <p className={s.eyebrow}>Last changed on 26 December 2026.</p>

    <h2>In short</h2>
    <ul>
      <li>Gloam has no ads and no tracking, and you need no account with us.</li>
      <li>Your work stays on your own device, unless you use AI or sign in to a Gloam that runs on another computer.</li>
      <li>AI is optional. Your work is sent to OpenAI, Anthropic or Google only after you allow that company, and only when you use AI.</li>
      <li>You can turn AI off, or take a permission back, in Settings at any time.</li>
    </ul>

    <h2>Who Gloam is for</h2>
    <p>Gloam is for adults. You must be 18 or older to use it. Before you can use AI, Gloam asks you to confirm that you are. It keeps only that you confirmed it, and never asks for your age, your birth date or an ID. Nobody under 18 should use Gloam or give it any information.</p>

    <h2>What is kept on your device</h2>
    <p>Gloam keeps these on the device or computer you use it on:</p>
    <ul>
      <li>Your projects: plans, conversations with the AI, Atlas entries, pictures, maps and rules.</li>
      <li>Recordings of your characters’ lines, and the voice files if you download them. The recordings of lines used in a game are part of it, so everyone you give the game to gets them.</li>
      <li>Saves you make while playing.</li>
      <li>Your AI profiles, their spending limits, what you have allowed, and that you confirmed you are 18 or older.</li>
      <li>Your AI keys. The Mac app encrypts them with a secret kept in your Mac’s Keychain. The version that runs in a browser keeps them in a file that only your computer account can read.</li>
      <li>A record of what each AI request cost. It holds the time, the kind of request, the AI model and the cost. It does not hold what was sent or answered.</li>
      <li>A code made from each key you have used, so that Gloam can go on counting what the key has spent. The key cannot be worked out from it.</li>
    </ul>
    <p>None of this is sent to the people who make Gloam, unless you sign in to a Gloam that runs on one of their computers, as described below.</p>

    <h2>What is sent to AI companies</h2>
    <p>Gloam’s AI is run by other companies: OpenAI, Anthropic and Google. You choose which by adding a key from that company, or by using the AI that someone who invited you shares with you. Before anything goes to a company for the first time, Gloam shows what is sent and asks for your permission. If you say no, nothing is sent there, and you can still make your game without AI.</p>
    <p>Each request goes straight from the computer that runs Gloam to the company. It carries the key in use, so that the company knows whose account to charge, and the company can see the internet address it came from. Gloam does not add your name, your email address or the name of your profile. Anything personal that you write into your game or to the AI is sent as part of it, so leave out what you do not want to share.</p>
    <p>The company uses what it receives to write the answer, draw the picture or speak the line. Its own terms and privacy rules apply to it.</p>

    <h2>OpenAI</h2>
    <p>If you allow OpenAI and use AI from it, Gloam may send:</p>
    <ul>
      <li>What you write to Gloam’s AI, and the conversation so far</li>
      <li>Your game’s title, plan, story and Atlas descriptions</li>
      <li>The maps, pieces and rules that a problem in your game is about</li>
      <li>Pictures from your Atlas, when you ask for them to be checked</li>
      <li>Descriptions of the pictures you ask Gloam to make</li>
    </ul>
    <p>OpenAI says it does not train its models on this unless the owner of the key has chosen to allow it. It normally keeps it for up to 30 days to look for misuse, and longer if the law or safety requires it. This is what OpenAI said in December 2026.</p>
    <p>Its terms: <a href="https://openai.com/policies">https://openai.com/policies</a></p>
    <p>How it handles data: <a href="https://developers.openai.com/api/docs/guides/your-data">https://developers.openai.com/api/docs/guides/your-data</a></p>

    <h2>Anthropic</h2>
    <p>If you allow Anthropic and use AI from it, Gloam may send:</p>
    <ul>
      <li>What you write to Gloam’s AI, and the conversation so far</li>
      <li>Your game’s title, plan, story and Atlas descriptions</li>
      <li>The maps, pieces and rules that a problem in your game is about</li>
      <li>Pictures from your Atlas, when you ask for them to be checked</li>
    </ul>
    <p>Anthropic says it does not train its models on this unless the owner of the key has chosen to allow it. It normally deletes it within 30 days. It can keep what its safety checks flag for up to 2 years, and longer if the law requires it. This is what Anthropic said in December 2026.</p>
    <p>Its terms: <a href="https://www.anthropic.com/legal/commercial-terms">https://www.anthropic.com/legal/commercial-terms</a></p>
    <p>How it handles data: <a href="https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data">https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data</a></p>

    <h2>Google</h2>
    <p>If you allow Google and use AI from it, Gloam may send:</p>
    <ul>
      <li>Descriptions of the pictures you ask Gloam to make with Gemini</li>
      <li>The words of lines you ask Gemini to act, the voice you chose and how you want them said</li>
    </ul>
    <p>With a paid key, Google says it does not use this to improve its products, and keeps it for 55 days to look for misuse. With a free key, Google may use it to improve its products, and people may read it. This is what Google said in December 2026.</p>
    <p>Its terms: <a href="https://ai.google.dev/gemini-api/terms">https://ai.google.dev/gemini-api/terms</a></p>
    <p>How it handles data: <a href="https://ai.google.dev/gemini-api/docs/usage-policies">https://ai.google.dev/gemini-api/docs/usage-policies</a></p>

    <h2>Voices made on your computer</h2>
    <p>The free voices for your characters are made on the computer that runs Gloam, not by an AI company. Their lines are not sent to anyone, so these voices need no permission and keep working when AI is off. A line is sent to Google only if you ask Gemini to act it.</p>
    <p>The voice files are downloaded once, from Hugging Face, and only when you press Download the voices. Hugging Face can see the internet address of the computer that runs Gloam, and which files it asked for. It gets nothing from your game. How it handles data: <a href="https://huggingface.co/privacy">https://huggingface.co/privacy</a></p>

    <h2>If you open Gloam from another device</h2>
    <p>The person who runs Gloam on a computer can give it a web address of its own. What passes between a device and that computer then goes through Cloudflare, which carries it and could read it.</p>
    <p>If you only look around without signing in, what you make stays in your browser, and there is no AI.</p>
    <p>If you sign in, your projects are also stored on the computer that runs Gloam, with the name you gave your device. If you sign in as a guest, your profiles and AI keys are kept there too, in a file that is not encrypted. The person that computer belongs to could read your projects and keys. Only sign in or add a key if you trust that person. AI requests are sent from that computer.</p>
    <p>The person who invites you as a guest can share their AI with you, up to an amount they choose. Your requests then go to the AI company with their key and are charged to their account. You never see the key. Gloam still asks for your permission first. It shows that person how much you have spent, and they can change the amount or turn it off at any time.</p>

    <h2>If you test Gloam through TestFlight</h2>
    <p>TestFlight is run by Apple. Apple may give us crash reports, details about your device and how you used the test version, and any feedback you send through it. We use them only to fix and improve Gloam. Apple’s own privacy policy applies to TestFlight.</p>

    <h2>Changing your mind, and deleting things</h2>
    <ul>
      <li>To stop using AI, open Settings and turn AI off. A request that is already on its way cannot be called back.</li>
      <li>To take back permission for one company, open Settings and choose Take back beside its name.</li>
      <li>To delete a key, open Profile and remove the key or the whole profile.</li>
      <li>Gloam has no button for deleting a single project yet. To delete everything the Mac app keeps, quit Gloam and delete the folder Library/Containers/com.shannonphillips.gloam in your home folder.</li>
      <li>If you run Gloam in a browser, delete the folder .kiln in your home folder, and clear the browser’s website data for Gloam.</li>
      <li>Removing a guest deletes the guest’s keys, profiles and permissions. The guest’s projects and the record of what they spent stay until the person whose computer it is deletes them. As a guest, ask that person.</li>
      <li>To delete what OpenAI, Anthropic or Google still has, ask that company, because we cannot see it or delete it for you.</li>
    </ul>

    <h2>Who we share with</h2>
    <p>We do not sell your data or share it for advertising. Your work goes only to the AI companies you allow and, if you use a web address, through Cloudflare. We choose companies whose terms commit them to protecting your data at least as well as this policy and Apple’s rules require.</p>

    <h2>Changes</h2>
    <p>If Gloam starts to send something new, or to another company, this policy changes first, and Gloam asks for your permission again before sending it.</p>

    <h2>Contact</h2>
    <p>For questions, or a request about your data, write to <a href="mailto:contact@doxleapps.com">contact@doxleapps.com</a>.</p>
  </DoxleLegalShell>;
}
