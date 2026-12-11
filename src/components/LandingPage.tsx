"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import "@/app/landing.css";

type Lang = "de" | "en";

const TYPING_PROMPTS: Record<Lang, string[]> = {
  de: [
    "Warum fallen Gegenstände zur Erde?",
    "Wie funktioniert das menschliche Herz?",
    "Was ist Photosynthese?",
    "Warum entstehen Jahreszeiten?",
  ],
  en: [
    "Why do objects fall towards the Earth?",
    "How does the human heart work?",
    "What is photosynthesis?",
    "Why do seasons change?",
  ],
};

const PHYSICS_HINTS: Record<Lang, Record<string, string>> = {
  de: {
    A: "Gut. Jetzt begründe: Welche Kraft wirkt zwischen der Erde und einem fallenden Gegenstand?",
    B: "Denk an einen dunklen Raum. Hören Gegenstände auf zu fallen, wenn das Licht aus ist?",
    C: "Wenn Luft Gegenstände nach unten drückt: Was passiert mit einer Feder im Vakuum? Überlege noch einmal.",
    D: "Wiegt ein fallender Ball unten mehr als oben? Vergleiche mit dem, was du weißt.",
  },
  en: {
    A: "Good. Now explain your reasoning: what force acts between the Earth and a falling object?",
    B: "Think about a pitch-dark room. Do objects stop falling when the lights are off?",
    C: "If air pushed objects down, what happens to a feather inside a vacuum chamber? Reconsider.",
    D: "Does a falling ball have more mass at the bottom than at the top? Compare with what you know.",
  },
};

export function LandingPage() {
  const [lang, setLang] = useState<Lang>("de");
  const [selectedOpt, setSelectedOpt] = useState<string | null>(null);
  const [typedText, setTypedText] = useState("");
  const [typedSub, setTypedSub] = useState("");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Real Neon Postgres waitlist form state
  const [waitlistEmail, setWaitlistEmail] = useState("");
  const [waitlistRole, setWaitlistRole] = useState<"student" | "parent" | "teacher" | "school">(
    "student"
  );
  const [waitlistSubmitting, setWaitlistSubmitting] = useState(false);
  const [waitlistMessage, setWaitlistMessage] = useState<string | null>(null);
  const [waitlistError, setWaitlistError] = useState<string | null>(null);

  const isDe = lang === "de";

  // Actively upgrade any returning visitor's legacy v1/v2 PWA Service Worker on "/"
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {});
  }, []);

  // Interactive constellation canvas (#net) matching the user's exact visual script
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const x = c.getContext("2d");
    if (!x) return;

    const rm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0;
    let h = 0;
    let rafId = 0;
    let P: Array<{ x: number; y: number; vx: number; vy: number }> = [];

    const rs = () => {
      const d = window.devicePixelRatio || 1;
      w = c.clientWidth;
      h = c.clientHeight;
      c.width = w * d;
      c.height = h * d;
      x.setTransform(d, 0, 0, d, 0, 0);
      const n = Math.max(18, Math.min(95, Math.round((w * h) / 16000)));
      P = [];
      for (let i = 0; i < n; i++) {
        P.push({
          x: Math.random() * w,
          y: Math.random() * h,
          vx: (Math.random() - 0.5) * 0.25,
          vy: (Math.random() - 0.5) * 0.25,
        });
      }
    };

    const dr = () => {
      x.clearRect(0, 0, w, h);
      for (let i = 0; i < P.length; i++) {
        const a = P[i];
        if (!rm) {
          a.x += a.vx;
          a.y += a.vy;
          if (a.x < 0 || a.x > w) a.vx *= -1;
          if (a.y < 0 || a.y > h) a.vy *= -1;
        }
        for (let j = i + 1; j < P.length; j++) {
          const b = P[j];
          const dist = Math.hypot(a.x - b.x, a.y - b.y);
          if (dist < 140) {
            x.strokeStyle = `rgba(143,132,255,${0.28 * (1 - dist / 140)})`;
            x.lineWidth = 1;
            x.beginPath();
            x.moveTo(a.x, a.y);
            x.lineTo(b.x, b.y);
            x.stroke();
          }
        }
        x.fillStyle = "rgba(190,182,255,.7)";
        x.beginPath();
        x.arc(a.x, a.y, 1.6, 0, 6.3);
        x.fill();
      }
      if (!rm) rafId = window.requestAnimationFrame(dr);
    };

    rs();
    dr();
    const onResize = () => {
      rs();
      if (rm) dr();
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  // Animated typing prompt loop
  useEffect(() => {
    const prompts = TYPING_PROMPTS[lang];
    const doneSub = isDe
      ? "4 Antwortmöglichkeiten. Eine ist richtig. Du entscheidest."
      : "4 answer options. One is correct. You decide.";

    const rm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (rm) {
      setTypedText(prompts[0]);
      setTypedSub(doneSub);
      return;
    }

    let cancelled = false;
    let i = 0;
    let k = 0;
    let timer: number | undefined;

    const tick = () => {
      if (cancelled) return;
      if (k <= prompts[i].length) {
        setTypedText(prompts[i].slice(0, k++));
        timer = window.setTimeout(tick, 55);
      } else {
        setTypedSub(doneSub);
        timer = window.setTimeout(() => {
          if (cancelled) return;
          setTypedSub("");
          k = 0;
          i = (i + 1) % prompts.length;
          tick();
        }, 2600);
      }
    };

    setTypedText("");
    setTypedSub("");
    tick();
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [lang, isDe]);

  const handleWaitlistSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWaitlistSubmitting(true);
    setWaitlistError(null);
    setWaitlistMessage(null);
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: waitlistEmail,
          role: waitlistRole,
          language: lang,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error saving waitlist entry.");
      setWaitlistMessage(data.message);
      setWaitlistEmail("");
    } catch (err) {
      setWaitlistError(err instanceof Error ? err.message : "Could not join waitlist.");
    } finally {
      setWaitlistSubmitting(false);
    }
  };

  const hintDisplay = selectedOpt
    ? PHYSICS_HINTS[lang][selectedOpt]
    : isDe
    ? "Welche Antwort ist richtig? Und warum denkst du das?"
    : "Which answer is correct? And why do you think so?";

  return (
    <div className="lanos-landing">
      {/* Fixed Editorial Top Nav */}
      <nav className="l-nav">
        <a className="wmk" href="#top" aria-label="LANOS AI">
          <img className="blend" src="/brand/lanos-wordmark.png" alt="LANOS" />
          <span>AI</span>
        </a>
        <ul>
          <li>
            <a href="#warum">{isDe ? "Warum" : "Why"}</a>
          </li>
          <li>
            <a href="#was">{isDe ? "Was ist LANOS AI" : "What is LANOS AI"}</a>
          </li>
          <li>
            <a href="#think">Think</a>
          </li>
          <li>
            <a href="#exam">Exam</a>
          </li>
          <li>
            <a href="#study">Study</a>
          </li>
          <li>
            <a href="#faq">FAQ</a>
          </li>
        </ul>
        <div className="nav-actions">
          <div className="lang-pill" role="group" aria-label="Language switch">
            <button
              type="button"
              className={lang === "de" ? "active" : ""}
              onClick={() => setLang("de")}
            >
              DE
            </button>
            <button
              type="button"
              className={lang === "en" ? "active" : ""}
              onClick={() => setLang("en")}
            >
              EN
            </button>
          </div>
          <a className="btn ghost sm nav-waitlist-btn" href="#warteliste">
            {isDe ? "Warteliste" : "Waitlist"}
          </a>
          <Link className="btn sm" href="/app">
            {isDe ? "App öffnen" : "Open App"}
          </Link>
        </div>
      </nav>

      {/* Hero Section */}
      <header className="hero" id="top">
        <canvas id="net" ref={canvasRef} aria-hidden="true" />
        <div>
          <h1>
            {isDe ? (
              <>
                Die KI, die dich <span className="serif">selbst denken lässt.</span>
              </>
            ) : (
              <>
                The AI that lets you <span className="serif">think for yourself.</span>
              </>
            )}
          </h1>
          <p className="tag">
            {isDe ? "KI für menschliche Intelligenz." : "AI for human intelligence."}
          </p>
          <p>
            {isDe
              ? "Die Zukunft des Lernens besteht nicht darin, immer schneller Antworten zu bekommen. Sie besteht darin, selbst bessere Fragen zu stellen, Zusammenhänge zu verstehen und eigene Lösungen zu entwickeln."
              : "The future of learning is not about getting answers faster. It is about asking better questions, understanding connections, and developing your own solutions."}
          </p>
          <p>
            {isDe
              ? "LANOS AI ist ein KI-gestützter Lernbegleiter für Schülerinnen und Schüler unter 20 Jahren — in allen Sprachen, individuell angepasst an Alter und Klasse."
              : "LANOS AI is an AI-powered learning companion for students under 20 — supporting every world language, calibrated precisely to your age and school class."}
          </p>
          <p>
            {isDe
              ? "Statt fertige Antworten zu liefern, begleitet LANOS AI junge Menschen auf ihrem eigenen Denk- und Lernweg."
              : "Instead of handing over ready-made answers, LANOS AI guides young minds through their own reasoning and discovery."}
          </p>
          <p>
            {isDe
              ? "Mit interaktiven Denkaufgaben, intelligenten Prüfungen und geführten Lernprozessen fördert LANOS AI selbstständiges Denken, kritisches Denken und Problemlösungsfähigkeiten."
              : "Through interactive thinking challenges, intelligent exams, and guided study pathways, LANOS AI builds independent thinking, critical reasoning, and problem-solving skills."}
          </p>
          <p className="tag">
            <strong>
              {isDe
                ? "Denk selbst. Verstehe mehr. Lerne besser."
                : "Think for yourself. Understand more. Learn better."}
            </strong>
          </p>
          <div className="ctas">
            <Link className="btn" href="/app">
              {isDe ? "LANOS App jetzt starten" : "Launch LANOS App"}
            </Link>
            <a className="btn ghost" href="#warteliste">
              {isDe ? "Auf die Warteliste" : "Join Waitlist"}
            </a>
            <a className="btn ghost" href="#was">
              {isDe ? "So funktioniert LANOS AI" : "How LANOS AI Works"}
            </a>
          </div>
          <Link href="/app" className="prompt" aria-label="Open LANOS AI Thinking Workspace">
            <span className="plus">+</span>
            <span className="ty-text">{typedText}</span>
            <i className="cur" />
            <b>✦</b>
          </Link>
          <p className="res2">{typedSub}</p>
        </div>

        <div className="logo">
          <img className="mark" src="/brand/lanos-mark.png" alt="LANOS AI Logo" />
          <img className="wm" src="/brand/lanos-wordmark.png" alt="LANOS" />
        </div>
      </header>

      {/* Marquee Ribbon */}
      <div className="mq" aria-hidden="true">
        <div>
          {[0, 1, 2, 3].map((idx) => (
            <React.Fragment key={idx}>
              <span>LANOS AI</span>
              <span className="serif">{isDe ? "Denk selbst." : "Think deeply."}</span>
              <span>{isDe ? "Verstehe mehr." : "Understand more."}</span>
              <span className="serif">{isDe ? "Lerne besser." : "Learn better."}</span>
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* 01 · Warum LANOS AI */}
      <section id="warum">
        <span className="k">{isDe ? "01 · Warum LANOS AI?" : "01 · Why LANOS AI?"}</span>
        <h2>
          {isDe ? (
            <>
              Wir lernen immer mehr. Aber denken wir auch{" "}
              <span className="serif">selbstständig?</span>
            </>
          ) : (
            <>
              We access more answers than ever. But are we thinking{" "}
              <span className="serif">independently?</span>
            </>
          )}
        </h2>
        <div className="split">
          <div>
            <p className="lead">
              {isDe
                ? "Künstliche Intelligenz verändert die Art und Weise, wie Schülerinnen und Schüler lernen."
                : "Artificial intelligence is transforming how students learn around the world."}
            </p>
            <p>
              {isDe
                ? "Heute kann man fast jede Frage innerhalb weniger Sekunden an eine KI stellen. Die Antwort kommt sofort. Sie ist oft gut formuliert, ausführlich und scheinbar vollständig."
                : "Today you can ask almost any question to an AI and get an instant, polished answer in seconds."}
            </p>
            <p>
              {isDe
                ? "Doch genau hier entsteht eine neue Herausforderung."
                : "Yet that is exactly where a new educational challenge begins."}
            </p>
          </div>
          <div>
            <p>
              {isDe
                ? "Wenn Schülerinnen und Schüler ihre Aufgaben regelmäßig von einer KI lösen lassen, besteht die Gefahr, dass sie wichtige Denkprozesse überspringen."
                : "When students routinely let AI solve their work, they risk skipping the core reasoning processes that build real intelligence."}
            </p>
            <p>
              {isDe
                ? "Sie erhalten Ergebnisse, ohne die dahinterliegenden Zusammenhänge wirklich zu verstehen."
                : "They receive outputs without grasping the cause-and-effect connections underneath."}
            </p>
            <p>
              {isDe
                ? "Sie können Antworten kopieren, ohne sie erklären zu können."
                : "They can copy answers without being able to explain them."}
            </p>
            <p>
              {isDe
                ? "Sie können Aufgaben erledigen, ohne selbst Lösungen entwickelt zu haben."
                : "They can finish assignments without ever developing independent problem-solving habits."}
            </p>
          </div>
        </div>
        <blockquote>
          {isDe
            ? "Das Problem ist nicht die künstliche Intelligenz selbst. Das Problem entsteht, wenn KI das Denken übernimmt, anstatt es zu fördern."
            : "The problem is not artificial intelligence itself. The problem begins when AI replaces thinking instead of strengthening it."}
        </blockquote>

        <h3 style={{ marginTop: 80 }}>
          {isDe ? "Die Herausforderungen des heutigen Lernens" : "The Challenges of Modern Learning"}
        </h3>
        <div className="cols">
          <div>
            <span className="n">1</span>
            <h4>{isDe ? "Antworten ohne Verständnis" : "Answers without understanding"}</h4>
            <p>
              {isDe
                ? "Schüler erhalten fertige Lösungen, ohne sich intensiv mit dem Lernstoff auseinanderzusetzen."
                : "Students get ready-made solutions without deeply engaging with the underlying concept."}
            </p>
          </div>
          <div>
            <span className="n">2</span>
            <h4>{isDe ? "Weniger eigenständiges Denken" : "Less independent reasoning"}</h4>
            <p>
              {isDe
                ? "Wenn eine KI jede Aufgabe übernimmt, fehlt häufig die Gelegenheit, selbst nach Lösungen zu suchen."
                : "When AI completes every task, learners miss the mental workout of discovering solutions themselves."}
            </p>
          </div>
          <div>
            <span className="n">3</span>
            <h4>{isDe ? "Unsichtbare Wissenslücken" : "Hidden knowledge gaps"}</h4>
            <p>
              {isDe
                ? "Eine richtige Antwort bedeutet nicht automatisch, dass ein Thema verstanden wurde."
                : "Submitting a correct answer does not automatically mean the student truly understands the topic."}
            </p>
          </div>
          <div>
            <span className="n">4</span>
            <h4>{isDe ? "Fehlende Problemlösungserfahrung" : "Missing problem-solving practice"}</h4>
            <p>
              {isDe
                ? "Schüler lernen weniger, unterschiedliche Lösungswege zu vergleichen und eigene Entscheidungen zu treffen."
                : "Students practice less at comparing competing possibilities and justifying their own choices."}
            </p>
          </div>
          <div>
            <span className="n">5</span>
            <h4>{isDe ? "Abhängigkeit von fertigen Lösungen" : "Dependence on ready-made answers"}</h4>
            <p>
              {isDe
                ? "Wer sich ständig auf vorgegebene Antworten verlässt, kann Schwierigkeiten bekommen, unbekannte Probleme selbstständig zu lösen."
                : "Relying constantly on pre-generated answers makes unfamiliar real-world problems much harder to solve alone."}
            </p>
          </div>
        </div>

        <h3 style={{ marginTop: 80 }}>{isDe ? "Unsere Überzeugung" : "Our Belief"}</h3>
        <p className="lead">
          {isDe
            ? "Wir glauben, dass künstliche Intelligenz nicht dazu da sein sollte, menschliches Denken zu ersetzen."
            : "We believe artificial intelligence should never exist to replace human thinking."}
        </p>
        <p className="lead">
          {isDe
            ? "Sie sollte Menschen dabei helfen, ihr eigenes Potenzial zu entwickeln."
            : "It should empower young minds to unlock their own intellectual potential."}
        </p>
        <p className="lead">
          <strong>
            {isDe ? "Deshalb wurde LANOS AI entwickelt." : "That is why LANOS AI was built."}
          </strong>
        </p>
      </section>

      {/* 02 · Was ist LANOS AI */}
      <section id="was">
        <span className="k">{isDe ? "02 · Was ist LANOS AI?" : "02 · What is LANOS AI?"}</span>
        <h2>
          {isDe ? (
            <>
              Ein KI-Lernbegleiter mit einem <span className="serif">anderen Ansatz.</span>
            </>
          ) : (
            <>
              An AI learning companion with a <span className="serif">different philosophy.</span>
            </>
          )}
        </h2>
        <div className="phonerow">
          <Link href="/app" className="phone" aria-label="Open LANOS App Preview">
            <div className="pill">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#cfcfdc" strokeWidth="1.8" strokeLinecap="round">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
              <span className="on">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round">
                  <path d="M4 11l8-7 8 7v9H4z" />
                </svg>
              </span>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#cfcfdc" strokeWidth="1.8" strokeLinecap="round">
                <path d="M9 4l11 9-5 1-2 5z" />
              </svg>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#cfcfdc" strokeWidth="1.8" strokeLinejoin="round">
                <path d="M12 6c-2-1.5-5-2-8-1v14c3-1 6-.5 8 1 2-1.5 5-2 8-1V5c-3-1-6-.5-8 1zM12 6v14" />
              </svg>
              <span className="me">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8">
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4 21c0-4 3.5-6 8-6s8 2 8 6" />
                </svg>
              </span>
            </div>
            <div className="pc">
              <img src="/brand/lanos-mark.png" alt="" />
              <img className="pw" src="/brand/lanos-wordmark.png" alt="" />
            </div>
            <div className="inp">
              <span>+</span>
              <em>{isDe ? "Frag LANOS AI zu denken…" : "Ask LANOS AI to think…"}</em>
              <b>✦</b>
            </div>
          </Link>

          <div className="stats">
            <div>
              <b>4</b>
              <span>
                {isDe
                  ? "Antwortmöglichkeiten. Eine ist richtig."
                  : "Answer choices. One is correct — hidden until you reason it out."}
              </span>
            </div>
            <div>
              <b>3</b>
              <span>
                {isDe
                  ? "Lernbereiche mit einem gemeinsamen Lernprofil."
                  : "Connected learning modes sharing one intelligent profile."}
              </span>
            </div>
            <div>
              <b>10–20</b>
              <span>
                {isDe
                  ? "Fragen pro Prüfung mit persönlicher Analyse."
                  : "Exam questions with cognitive gap diagnosis and study plan."}
              </span>
            </div>
            <div>
              <b>∞</b>
              <span>
                {isDe
                  ? "Alle Sprachen weltweit — kalibriert auf Alter (6–19) & Klasse."
                  : "All world languages — calibrated to exact age (6–19) & school class."}
              </span>
            </div>
          </div>
        </div>

        <p className="lead">
          {isDe
            ? "LANOS AI ist keine gewöhnliche KI-Chatplattform."
            : "LANOS AI is not an ordinary AI chatbot."}
        </p>
        <p>
          {isDe
            ? "LANOS AI ist eine interaktive Lernplattform, die Schülerinnen und Schüler dabei unterstützt, Wissen selbstständig aufzubauen und ihre Denkfähigkeiten zu entwickeln."
            : "LANOS AI is an interactive cognitive development platform that trains students to build understanding and critical reasoning independently."}
        </p>
        <p>
          {isDe
            ? "Anstatt direkt die richtige Antwort zu präsentieren, stellt LANOS AI Aufgaben, gibt Hinweise und führt Lernende Schritt für Schritt zum eigenen Verständnis."
            : "Instead of immediately revealing answers, LANOS AI poses structured challenges, offers scaffolded hints, and guides learners step by step."}
        </p>
        <p>
          {isDe
            ? "Dabei verbindet LANOS AI drei zentrale Lernbereiche:"
            : "LANOS AI unifies three core learning modes:"}
        </p>
        <div className="cols">
          <div>
            <span className="n">THINK</span>
            <h4>{isDe ? "Selbstständig denken" : "Think independently"}</h4>
            <p>
              {isDe
                ? "Schüler erhalten Denkaufgaben mit vier Antwortmöglichkeiten."
                : "Students receive 4-option thinking challenges calibrated to their age and class."}
            </p>
            <p>
              {isDe
                ? "Sie müssen überlegen, vergleichen, analysieren und eine eigene Entscheidung treffen."
                : "They compare possibilities, analyze causes, and justify their own choice."}
            </p>
          </div>
          <div>
            <span className="n">EXAM</span>
            <h4>{isDe ? "Wissen überprüfen" : "Test understanding"}</h4>
            <p>
              {isDe
                ? "Schüler können zu nahezu jedem Thema individuelle Prüfungen erstellen und ihr Wissen testen."
                : "Generate tailored 10, 15, or 20-question examinations on any subject or chapter."}
            </p>
            <p>
              {isDe
                ? "Die Ergebnisse zeigen nicht nur die erreichte Punktzahl, sondern auch mögliche Wissenslücken."
                : "Results diagnose conceptual gaps and root causes—not just raw marks."}
            </p>
          </div>
          <div>
            <span className="n">STUDY</span>
            <h4>{isDe ? "Selbstständig lernen" : "Guided discovery"}</h4>
            <p>
              {isDe
                ? "LANOS AI erklärt Themen Schritt für Schritt."
                : "LANOS AI breaks complex topics into 10 structured, adaptive discovery steps."}
            </p>
            <p>
              {isDe
                ? "Mit einfachen Erklärungen, wichtigen Begriffen, Beispielen und gezielten Fragen entwickeln Schüler ihr eigenes Verständnis."
                : "Through core terms, vivid examples, guiding questions, and self-assessment, students construct their own explanations."}
            </p>
          </div>
        </div>
        <h3 style={{ marginTop: 70 }}>
          {isDe
            ? "Drei Bereiche. Eine gemeinsame Lernintelligenz."
            : "Three Modes. One Connected Learning Intelligence."}
        </h3>
        <p>{isDe ? "Alle drei Bereiche arbeiten zusammen." : "All three modes work together seamlessly."}</p>
        <p>
          {isDe
            ? "LANOS AI erkennt, welche Themen ein Schüler bereits versteht, wo Schwierigkeiten auftreten und welche Inhalte noch geübt werden sollten."
            : "LANOS AI tracks what a student already understands, where misconceptions occur, and which concepts need guided reinforcement."}
        </p>
        <p>
          {isDe
            ? "So entsteht ein Lernprozess, der sich an den individuellen Fortschritt anpasst."
            : "Every session adapts to the learner's real progress over time."}
        </p>
      </section>

      {/* 03 · THINK */}
      <section id="think">
        <span className="k">03 · THINK</span>
        <h2>
          {isDe ? (
            <>
              Nicht sofort antworten. Erst selbst <span className="serif">nachdenken.</span>
            </>
          ) : (
            <>
              Don&apos;t jump to answers. <span className="serif">Think first.</span>
            </>
          )}
        </h2>
        <div className="vis">
          <svg
            viewBox="0 0 900 320"
            role="img"
            aria-label={
              isDe
                ? "Eine Frage verzweigt sich in vier Antwortmöglichkeiten"
                : "One question branches into four answer possibilities"
            }
          >
            <defs>
              <filter id="g-think">
                <feGaussianBlur stdDeviation="4" result="b" />
                <feMerge>
                  <feMergeNode in="b" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            <g stroke="#5b4bff" strokeOpacity=".45" fill="none">
              <path d="M156 160C300 160 380 40 534 40" />
              <path d="M156 160C300 160 380 120 534 120" />
              <path d="M156 160C300 160 380 200 534 200" />
              <path d="M156 160C300 160 380 280 534 280" />
            </g>
            <circle cx="110" cy="160" r="46" fill="#000" stroke="#8f84ff" strokeWidth="2" filter="url(#g-think)" />
            <text x="110" y="176" textAnchor="middle" fill="#fff" fontSize="46" fontWeight="200">
              ?
            </text>
            <g fontFamily="Outfit,sans-serif" fontSize="22" textAnchor="middle">
              <circle cx="560" cy="40" r="26" fill="#5b4bff" filter="url(#g-think)">
                <animate attributeName="r" values="26;30;26" dur="3s" repeatCount="indefinite" />
              </circle>
              <text x="560" y="48" fill="#fff">
                A
              </text>
              <circle cx="560" cy="120" r="26" fill="#000" stroke="#3a3a55" />
              <text x="560" y="128" fill="#9a9aae">
                B
              </text>
              <circle cx="560" cy="200" r="26" fill="#000" stroke="#3a3a55" />
              <text x="560" y="208" fill="#9a9aae">
                C
              </text>
              <circle cx="560" cy="280" r="26" fill="#000" stroke="#3a3a55" />
              <text x="560" y="288" fill="#9a9aae">
                D
              </text>
            </g>
            <g fontFamily="Outfit,sans-serif" fontSize="18" fill="#9a9aae">
              <text x="610" y="46" fill="#8f84ff">
                {isDe ? "Warum hast du diese Antwort gewählt?" : "Why did you choose this answer?"}
              </text>
              <text x="610" y="126">
                {isDe ? "Eine richtige Antwort" : "One scientifically correct option"}
              </text>
              <text x="610" y="206">
                {isDe ? "Drei plausible Alternativen" : "Three plausible misconceptions"}
              </text>
              <text x="610" y="286">
                {isDe ? "Erst denken, dann entscheiden" : "Reason first, then decide"}
              </text>
            </g>
          </svg>
        </div>

        <p className="lead">
          {isDe
            ? "THINK ist der Bereich, in dem selbstständiges Denken aktiv trainiert wird."
            : "THINK is where independent critical thinking is actively trained."}
        </p>
        <p>
          {isDe
            ? "Schüler können eine Frage, ein Thema oder ein Problem eingeben."
            : "Students can enter any academic question, topic, concept, or problem in any language."}
        </p>
        <p>
          {isDe
            ? "LANOS AI verwandelt diese Eingabe in eine interaktive Denkaufgabe mit vier Antwortmöglichkeiten."
            : "LANOS AI transforms it into a structured 4-option thinking challenge."}
        </p>
        <p>
          {isDe
            ? "Eine Antwort ist richtig. Drei weitere Antworten sind plausible Alternativen."
            : "One option is correct; three are realistic, meaningful misconceptions."}
        </p>
        <p>
          {isDe
            ? "Die Aufgabe besteht nicht nur darin, die richtige Antwort auszuwählen. Der Schüler soll auch verstehen, warum seine Entscheidung richtig oder falsch ist."
            : "The goal isn't just picking a letter—it is understanding why your reasoning holds."}
        </p>

        <h3 style={{ marginTop: 50 }}>{isDe ? "So funktioniert THINK" : "How THINK Works"}</h3>
        <div className="steps">
          <div className="step">
            <h4>{isDe ? "Schritt 1 – Eine Frage eingeben" : "Step 1 – Enter a question"}</h4>
            <div>
              <p>
                {isDe
                  ? "Der Schüler gibt ein Thema oder eine Frage ein. Beispiele:"
                  : "Enter any question or topic. Examples:"}
              </p>
              <ul>
                <li>{isDe ? "Warum fallen Gegenstände auf die Erde?" : "Why do objects fall towards Earth?"}</li>
                <li>{isDe ? "Wie funktioniert das menschliche Herz?" : "How does the human heart work?"}</li>
                <li>{isDe ? "Was ist Photosynthese?" : "What is photosynthesis?"}</li>
                <li>{isDe ? "Warum entstehen Jahreszeiten?" : "Why do seasons occur?"}</li>
                <li>{isDe ? "Wie kann man ein mathematisches Problem lösen?" : "How do we solve a mathematical problem?"}</li>
              </ul>
            </div>
          </div>
          <div className="step">
            <h4>{isDe ? "Schritt 2 – Vier Antwortmöglichkeiten erhalten" : "Step 2 – Receive four options"}</h4>
            <div>
              <p>
                {isDe
                  ? "LANOS AI erstellt eine Denkaufgabe mit vier unterschiedlichen Antwortmöglichkeiten. Die richtige Antwort wird zunächst nicht angezeigt."
                  : "LANOS AI builds a 4-option challenge with the correct answer strictly hidden on the server."}
              </p>
            </div>
          </div>
          <div className="step">
            <h4>{isDe ? "Schritt 3 – Selbst entscheiden" : "Step 3 – Decide independently"}</h4>
            <div>
              <p>
                {isDe
                  ? "Der Schüler vergleicht die Möglichkeiten und wählt eine Antwort aus."
                  : "The student compares possibilities, spots assumptions, and selects an option."}
              </p>
            </div>
          </div>
          <div className="step">
            <h4>{isDe ? "Schritt 4 – Eigene Gedanken erklären" : "Step 4 – Explain your reasoning"}</h4>
            <div>
              <p>{isDe ? "LANOS AI fragt:" : "LANOS AI asks:"}</p>
              <ul>
                <li>{isDe ? "Warum hast du diese Antwort gewählt?" : "Why did you choose this option?"}</li>
                <li>{isDe ? "Welche Überlegung hat dich zu dieser Entscheidung geführt?" : "What chain of reasoning led you there?"}</li>
                <li>{isDe ? "Welche anderen Möglichkeiten hast du ausgeschlossen?" : "Which other possibilities did you rule out?"}</li>
              </ul>
            </div>
          </div>
          <div className="step">
            <h4>{isDe ? "Schritt 5 – Hinweise erhalten" : "Step 5 – Receive scaffolded hints"}</h4>
            <div>
              <p>
                {isDe
                  ? "Wenn der Schüler Schwierigkeiten hat, gibt LANOS AI gezielte Hinweise. Die Hinweise sollen zum Nachdenken anregen, nicht die Lösung vorwegnehmen."
                  : "If stuck, LANOS AI provides progressive conceptual hints that spark insight without spoiling the answer."}
              </p>
            </div>
          </div>
          <div className="step">
            <h4>{isDe ? "Schritt 6 – Zusammenhänge verstehen" : "Step 6 – Build true mastery"}</h4>
            <div>
              <p>
                {isDe
                  ? "Der Schüler erhält Unterstützung dabei, die richtige Lösung und die dahinterliegenden Zusammenhänge zu verstehen."
                  : "Only after active reasoning does LANOS confirm mastery and connect the underlying concept."}
              </p>
            </div>
          </div>
        </div>

        {/* Interactive Physics Example */}
        <h3 style={{ marginTop: 70 }}>
          {isDe ? "Beispiel aus der Physik" : "Interactive Physics Example"}
        </h3>
        <div className="q" aria-live="polite">
          <small>{isDe ? "Frage" : "Challenge"}</small>
          <h4>
            {isDe
              ? "Warum fallen Gegenstände zur Erde?"
              : "Why do objects fall towards the Earth?"}
          </h4>
          {(
            isDe
              ? [
                  { id: "A", text: "A. Die Erde übt eine Gravitationskraft auf Gegenstände aus." },
                  { id: "B", text: "B. Gegenstände bewegen sich immer zur nächsten Lichtquelle." },
                  { id: "C", text: "C. Die Atmosphäre drückt alle Gegenstände nach unten." },
                  { id: "D", text: "D. Gegenstände werden beim Fallen automatisch schwerer." },
                ]
              : [
                  { id: "A", text: "A. The Earth exerts a gravitational attraction on objects." },
                  { id: "B", text: "B. Objects always move towards the nearest light source." },
                  { id: "C", text: "C. The atmosphere pushes every object downwards." },
                  { id: "D", text: "D. Objects automatically become heavier as they fall." },
                ]
          ).map((o) => (
            <button
              key={o.id}
              type="button"
              className={`opt${selectedOpt === o.id ? " sel" : ""}`}
              onClick={() => setSelectedOpt(o.id)}
            >
              {o.text}
            </button>
          ))}
          <p className="hint-box">{hintDisplay}</p>
        </div>
        <p style={{ marginTop: 24 }}>
          {isDe
            ? "LANOS AI fragt nicht nur nach der ausgewählten Antwort. Es interessiert sich auch für den Denkweg dahinter."
            : "LANOS AI doesn't just grade the letter—it coaches the reasoning behind your choice."}
        </p>

        <h3 style={{ marginTop: 50 }}>
          {isDe ? "Was wird durch THINK gefördert?" : "Skills Strengthened by THINK"}
        </h3>
        <ul className="chips">
          {(isDe
            ? [
                "Logisches Denken",
                "Kritisches Denken",
                "Analytisches Denken",
                "Entscheidungsfähigkeit",
                "Eigenständiges Problemlösen",
                "Begründungsfähigkeit",
                "Konzentration",
              ]
            : [
                "Logical Reasoning",
                "Critical Thinking",
                "Analytical Thinking",
                "Decision-Making",
                "Independent Problem-Solving",
                "Evidence-Based Justification",
                "Deep Focus",
              ]
          ).map((chip) => (
            <li key={chip}>{chip}</li>
          ))}
        </ul>
        <blockquote>
          {isDe
            ? "THINK trainiert nicht nur das Finden einer Antwort. Es trainiert den Weg dorthin."
            : "THINK does not just train finding an answer. It trains the mind's path to getting there."}
        </blockquote>
      </section>

      {/* 04 · EXAM */}
      <section id="exam">
        <span className="k">04 · EXAM</span>
        <h2>
          {isDe ? (
            <>
              Wissen testen. Wissenslücken erkennen.{" "}
              <span className="serif">Fortschritte verstehen.</span>
            </>
          ) : (
            <>
              Test knowledge. Spot gaps. <span className="serif">Understand progress.</span>
            </>
          )}
        </h2>
        <div className="vis">
          <svg
            viewBox="0 0 900 320"
            role="img"
            aria-label={
              isDe
                ? "Prüfungsauswertung mit 70 Prozent und vier Themenbalken"
                : "Exam evaluation showing 70 percent score and four concept bars"
            }
          >
            <defs>
              <filter id="g-exam">
                <feGaussianBlur stdDeviation="4" result="b" />
                <feMerge>
                  <feMergeNode in="b" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            <circle cx="150" cy="160" r="70" fill="none" stroke="#1d1d2a" strokeWidth="14" />
            <circle
              cx="150"
              cy="160"
              r="70"
              fill="none"
              stroke="#5b4bff"
              strokeWidth="14"
              strokeLinecap="round"
              strokeDasharray="307.9 439.8"
              transform="rotate(-90 150 160)"
              filter="url(#g-exam)"
            />
            <text x="150" y="172" textAnchor="middle" fill="#fff" fontFamily="Outfit,sans-serif" fontSize="40" fontWeight="200">
              70 %
            </text>
            <g fontFamily="Outfit,sans-serif" fontSize="17" fill="#9a9aae">
              <text x="330" y="62">
                {isDe ? "Ablauf der Photosynthese" : "Photosynthesis Process"}
              </text>
              <rect x="330" y="72" width="480" height="10" rx="5" fill="#1d1d2a" />
              <rect x="330" y="72" width="432" height="10" rx="5" fill="#5b4bff" />
              <text x="330" y="132">
                {isDe ? "Rolle des Chlorophylls" : "Role of Chlorophyll"}
              </text>
              <rect x="330" y="142" width="480" height="10" rx="5" fill="#1d1d2a" />
              <rect x="330" y="142" width="216" height="10" rx="5" fill="#8f84ff" opacity=".6" />
              <text x="330" y="202">
                {isDe ? "Bedeutung des Sonnenlichts" : "Role of Sunlight"}
              </text>
              <rect x="330" y="212" width="480" height="10" rx="5" fill="#1d1d2a" />
              <rect x="330" y="212" width="240" height="10" rx="5" fill="#8f84ff" opacity=".6" />
              <text x="330" y="272">
                {isDe ? "Bildung von Glucose" : "Glucose Formation"}
              </text>
              <rect x="330" y="282" width="480" height="10" rx="5" fill="#1d1d2a" />
              <rect x="330" y="282" width="400" height="10" rx="5" fill="#5b4bff" />
            </g>
          </svg>
        </div>

        <p className="lead">
          {isDe
            ? "EXAM ist der intelligente Prüfungsbereich von LANOS AI."
            : "EXAM is LANOS AI's intelligent assessment engine."}
        </p>
        <p>
          {isDe
            ? "Schüler können zu jedem geeigneten Unterrichtsthema eine individuelle Prüfung erstellen. Dabei können sie zwischen verschiedenen Prüfungsumfängen wählen."
            : "Generate curriculum-calibrated exams on any school subject, chapter, or topic in seconds."}
        </p>
        <h3 style={{ marginTop: 40 }}>{isDe ? "Individuelle Prüfungen" : "Flexible Exam Lengths"}</h3>
        <ul className="chips">
          <li>{isDe ? "10 Fragen" : "10 Questions"}</li>
          <li>{isDe ? "15 Fragen" : "15 Questions"}</li>
          <li>{isDe ? "20 Fragen" : "20 Questions"}</li>
        </ul>
        <p style={{ marginTop: 18 }}>
          {isDe
            ? "Jede Frage enthält vier Antwortmöglichkeiten. Es gibt genau eine richtige Antwort."
            : "Every question includes four carefully crafted choices with exactly one correct answer protected server-side."}
        </p>

        <h3 style={{ marginTop: 50 }}>{isDe ? "So funktioniert EXAM" : "How EXAM Works"}</h3>
        <div className="steps">
          <div className="step">
            <h4>{isDe ? "Schritt 1 – Thema auswählen" : "Step 1 – Choose a topic"}</h4>
            <div>
              <p>
                {isDe
                  ? "Der Schüler gibt ein Fach, ein Kapitel oder ein bestimmtes Thema ein. Beispiele:"
                  : "Enter any subject, chapter, or learning objective:"}
              </p>
              <ul>
                <li>{isDe ? "Biologie – Photosynthese" : "Biology – Photosynthesis"}</li>
                <li>{isDe ? "Mathematik – Algebra" : "Mathematics – Algebra"}</li>
                <li>{isDe ? "Physik – Newtonsche Gesetze" : "Physics – Laws of Motion"}</li>
                <li>{isDe ? "Chemie – Chemische Reaktionen" : "Chemistry – Chemical Reactions"}</li>
                <li>{isDe ? "Geschichte – Industrielle Revolution" : "History – Industrial Revolution"}</li>
              </ul>
            </div>
          </div>
          <div className="step">
            <h4>{isDe ? "Schritt 2 – Prüfung erstellen" : "Step 2 – Generate exam"}</h4>
            <div>
              <p>
                {isDe
                  ? "LANOS AI erstellt eine themenbezogene Prüfung mit der gewünschten Anzahl an Fragen."
                  : "LANOS AI creates a balanced 10, 15, or 20-question exam matched to your exact class and language."}
              </p>
            </div>
          </div>
          <div className="step">
            <h4>{isDe ? "Schritt 3 – Prüfung bearbeiten" : "Step 3 – Take the exam"}</h4>
            <div>
              <p>
                {isDe
                  ? "Der Schüler beantwortet die Fragen selbstständig. Ein Fortschrittsbalken zeigt, wie viele Fragen bereits bearbeitet wurden. Je nach Prüfungsmodus steht auch eine Zeitbegrenzung zur Verfügung."
                  : "Answer at your own focus pace with question navigation, progress indicator, and countdown timer."}
              </p>
            </div>
          </div>
          <div className="step">
            <h4>{isDe ? "Schritt 4 – Ergebnisse auswerten" : "Step 4 – Cognitive analysis"}</h4>
            <div>
              <p>
                {isDe
                  ? "Nach dem Absenden werden die Antworten automatisch überprüft. Der Schüler erhält seine Ergebnisse."
                  : "Upon submission, LANOS scores deterministically and runs deep cognitive gap diagnosis."}
              </p>
            </div>
          </div>
        </div>

        <h3 style={{ marginTop: 70 }}>
          {isDe ? "Mehr als nur eine Punktzahl" : "More Than Just a Score"}
        </h3>
        <p>
          {isDe
            ? "Eine Prüfung sollte nicht nur zeigen, wie viele Fragen richtig beantwortet wurden."
            : "An exam should do more than print a percentage."}
        </p>
        <p>
          {isDe
            ? "Sie sollte auch zeigen, was ein Schüler bereits verstanden hat und wo weitere Unterstützung notwendig ist. Deshalb analysiert LANOS AI die Ergebnisse."
            : "It should explain what you already master, why mistakes occurred, and what to study next."}
        </p>

        <h3 style={{ marginTop: 40 }}>
          {isDe ? "Persönliche Leistungsanalyse" : "Personal Performance Diagnosis"}
        </h3>
        <div className="cols">
          <div>
            <h4>{isDe ? "Wissensstand" : "Mastery Map"}</h4>
            <p>{isDe ? "Welche Inhalte beherrscht der Schüler bereits?" : "Which concepts are already rock-solid?"}</p>
          </div>
          <div>
            <h4>{isDe ? "Wissenslücken" : "Knowledge Gaps"}</h4>
            <p>{isDe ? "Welche Begriffe und Zusammenhänge wurden noch nicht ausreichend verstanden?" : "Which terms or mechanisms need deeper work?"}</p>
          </div>
          <div>
            <h4>{isDe ? "Fehleranalyse" : "Root-Cause Analysis"}</h4>
            <p>{isDe ? "Bei welchen Fragen und Konzepten treten Schwierigkeiten auf?" : "Distinguishes conceptual confusion from weak reasoning."}</p>
          </div>
          <div>
            <h4>{isDe ? "Lernempfehlungen" : "Study Recommendations"}</h4>
            <p>{isDe ? "Welche Themen sollten als Nächstes wiederholt werden?" : "Launches targeted STUDY guides for weak concepts in one click."}</p>
          </div>
          <div>
            <h4>{isDe ? "Fortschritt" : "Longitudinal Retention"}</h4>
            <p>{isDe ? "Wie verändert sich die Leistung über mehrere Prüfungen hinweg?" : "Tracks improvement across sessions rather than judging one score."}</p>
          </div>
        </div>

        <h3 style={{ marginTop: 70 }}>
          {isDe ? "Beispiel einer Prüfungsauswertung" : "Sample Exam Analysis"}
        </h3>
        <div className="res">
          <small>{isDe ? "Prüfung: Photosynthese" : "Examination: Photosynthesis"}</small>
          <b>70 %</b>
          <ul>
            <li>{isDe ? "Fragen insgesamt: 20" : "Total Questions: 20"}</li>
            <li>{isDe ? "Richtige Antworten: 14" : "Correct Answers: 14"}</li>
            <li>{isDe ? "Falsche Antworten: 6" : "Incorrect Answers: 6"}</li>
            <li>{isDe ? "Ergebnis: 70 %" : "Score: 70%"}</li>
          </ul>
          <p>
            <strong>{isDe ? "Zusätzliche Analyse: " : "Cognitive Insight: "}</strong>
            {isDe
              ? "Der Schüler versteht die grundlegenden Abläufe der Photosynthese. Bei der Funktion von Chlorophyll und der Bedeutung des Sonnenlichts besteht noch Lernbedarf."
              : "You understand the basic concepts of photosynthesis, but you need more practice with the role of chlorophyll and sunlight."}
          </p>
          <p style={{ margin: 0 }}>
            {isDe
              ? "LANOS AI empfiehlt deshalb eine gezielte Wiederholung dieser Inhalte im STUDY-Bereich."
              : "LANOS AI therefore recommends a targeted guided walkthrough in the STUDY page."}
          </p>
        </div>
        <blockquote>
          {isDe
            ? "EXAM zeigt nicht nur, was du erreicht hast. Es zeigt dir auch, wie du dich verbessern kannst."
            : "EXAM does not just show what you scored. It shows you exactly how to grow."}
        </blockquote>
      </section>

      {/* 05 · STUDY */}
      <section id="study">
        <span className="k">05 · STUDY</span>
        <h2>
          {isDe ? (
            <>
              Verstehen statt <span className="serif">auswendig lernen.</span>
            </>
          ) : (
            <>
              Understand deeply instead of <span className="serif">memorizing.</span>
            </>
          )}
        </h2>
        <div className="vis">
          <svg
            viewBox="0 0 900 320"
            role="img"
            aria-label={
              isDe
                ? "Fünf aufeinander aufbauende Lernschritte"
                : "Five progressive learning steps building upward"
            }
          >
            <defs>
              <filter id="g-study">
                <feGaussianBlur stdDeviation="4" result="b" />
                <feMerge>
                  <feMergeNode in="b" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            <rect x="50" y="250" width="150" height="60" rx="12" fill="#5b4bff" fillOpacity="0.12" stroke="#5b4bff" strokeOpacity="0.40" />
            <text x="125" y="282" textAnchor="middle" fill="#fff" fontFamily="Outfit,sans-serif" fontSize="17">
              {isDe ? "1 · Grundlagen" : "1 · Basics"}
            </text>
            <rect x="215" y="205" width="150" height="105" rx="12" fill="#5b4bff" fillOpacity="0.24" stroke="#5b4bff" strokeOpacity="0.55" />
            <text x="290" y="237" textAnchor="middle" fill="#fff" fontFamily="Outfit,sans-serif" fontSize="17">
              {isDe ? "2 · Anatomie" : "2 · Structure"}
            </text>
            <rect x="380" y="160" width="150" height="150" rx="12" fill="#5b4bff" fillOpacity="0.36" stroke="#5b4bff" strokeOpacity="0.70" />
            <text x="455" y="192" textAnchor="middle" fill="#fff" fontFamily="Outfit,sans-serif" fontSize="17">
              {isDe ? "3 · Blutkreislauf" : "3 · Circulation"}
            </text>
            <rect x="545" y="115" width="150" height="195" rx="12" fill="#5b4bff" fillOpacity="0.48" stroke="#5b4bff" strokeOpacity="0.85" />
            <text x="620" y="147" textAnchor="middle" fill="#fff" fontFamily="Outfit,sans-serif" fontSize="17">
              {isDe ? "4 · Funktion" : "4 · Mechanism"}
            </text>
            <rect x="710" y="70" width="150" height="240" rx="12" fill="#5b4bff" fillOpacity="0.60" stroke="#5b4bff" strokeOpacity="1.00" />
            <text x="785" y="102" textAnchor="middle" fill="#fff" fontFamily="Outfit,sans-serif" fontSize="17">
              {isDe ? "5 · Erklären" : "5 · Explain"}
            </text>
            <circle cx="785" cy="56" r="7" fill="#fff" filter="url(#g-study)">
              <animate attributeName="opacity" values="1;.3;1" dur="2.4s" repeatCount="indefinite" />
            </circle>
          </svg>
        </div>

        <p className="lead">
          {isDe
            ? "STUDY ist der geführte Lernbereich von LANOS AI."
            : "STUDY is LANOS AI's step-by-step guided discovery studio."}
        </p>
        <p>
          {isDe
            ? "Hier erhalten Schülerinnen und Schüler keine einfachen fertigen Antworten, sondern einen strukturierten Lernweg."
            : "Instead of copy-paste essays, students receive a complete 10-step learning pathway."}
        </p>
        <p>
          {isDe
            ? "Wenn ein Schüler ein Thema eingibt, erstellt LANOS AI passende Lerninhalte. Diese Inhalte werden in kleine, verständliche Schritte unterteilt. Der Schüler baut sein Wissen Schritt für Schritt auf."
            : "Every topic is unpacked into small, logical steps calibrated to the student's exact age, class, and language."}
        </p>

        <h3 style={{ marginTop: 50 }}>{isDe ? "So funktioniert STUDY" : "How STUDY Works"}</h3>
        <div className="cols">
          <div>
            <span className="n">1</span>
            <h4>{isDe ? "Thema auswählen" : "Pick any topic"}</h4>
            <p>{isDe ? "Der Schüler gibt eine Frage, ein Thema oder einen Lerninhalt ein." : "Enter any question, concept, or exam gap."}</p>
          </div>
          <div>
            <span className="n">2</span>
            <h4>{isDe ? "Grundlagen verstehen" : "Master fundamentals"}</h4>
            <p>{isDe ? "LANOS AI erklärt zunächst die wichtigsten Grundlagen." : "Clear foundational building blocks come first."}</p>
          </div>
          <div>
            <span className="n">3</span>
            <h4>{isDe ? "Wichtige Begriffe kennenlernen" : "Key terminology"}</h4>
            <p>{isDe ? "Zentrale Fachbegriffe werden einfach und verständlich erklärt." : "Essential academic terms defined cleanly for your class level."}</p>
          </div>
          <div>
            <span className="n">4</span>
            <h4>{isDe ? "Schrittweise lernen" : "Step-by-step logic"}</h4>
            <p>{isDe ? "Das Thema wird in logisch aufeinander aufbauende Lernschritte unterteilt." : "Small progressive steps each ending with a check-in thought."}</p>
          </div>
          <div>
            <span className="n">5</span>
            <h4>{isDe ? "Beispiele verstehen" : "Relatable examples"}</h4>
            <p>{isDe ? "Praktische Beispiele helfen dabei, die Zusammenhänge besser zu erkennen." : "Real-world scenarios tailored to your age group."}</p>
          </div>
          <div>
            <span className="n">6</span>
            <h4>{isDe ? "Denkfragen beantworten" : "Guiding questions"}</h4>
            <p>{isDe ? "LANOS AI stellt gezielte Fragen, mit denen der Schüler sein Verständnis überprüft." : "Open reasoning prompts that test genuine comprehension."}</p>
          </div>
          <div>
            <span className="n">7</span>
            <h4>{isDe ? "Eigenes Wissen anwenden" : "Construct your own answer"}</h4>
            <p>{isDe ? "Der Schüler bearbeitet kleine Aufgaben und entwickelt eigene Erklärungen." : "Practice exercises, own-words self-assessment, and a final knowledge check."}</p>
          </div>
        </div>

        <h3 style={{ marginTop: 70 }}>
          {isDe ? "Beispiel: Das menschliche Herz" : "Example: The Human Heart"}
        </h3>
        <p>
          {isDe
            ? "Ein Schüler möchte verstehen, wie das menschliche Herz funktioniert. LANOS AI könnte den Lernweg folgendermaßen aufbauen:"
            : "When a student asks how the human heart works, LANOS builds a progressive pathway:"}
        </p>
        <div className="steps">
          <div className="step">
            <h4>{isDe ? "Lernschritt 1 – Die Grundlagen" : "Step 1 – The Basics"}</h4>
            <div>
              <p>
                {isDe
                  ? "Was ist das Herz? Welche Aufgabe hat es im menschlichen Körper?"
                  : "What is the heart and what primary role does it serve in the body?"}
              </p>
            </div>
          </div>
          <div className="step">
            <h4>{isDe ? "Lernschritt 2 – Die Anatomie" : "Step 2 – Anatomy"}</h4>
            <div>
              <p>
                {isDe
                  ? "Welche Herzkammern gibt es? Welche Funktion haben die Herzklappen?"
                  : "What chambers make up the heart, and why are one-way valves essential?"}
              </p>
            </div>
          </div>
          <div className="step">
            <h4>{isDe ? "Lernschritt 3 – Der Blutkreislauf" : "Step 3 – Circulation"}</h4>
            <div>
              <p>
                {isDe
                  ? "Wie fließt das Blut durch das Herz? Was ist der Unterschied zwischen sauerstoffreichem und sauerstoffarmem Blut?"
                  : "How does blood travel through lungs and body? How do oxygenated and deoxygenated pathways stay separate?"}
              </p>
            </div>
          </div>
          <div className="step">
            <h4>{isDe ? "Lernschritt 4 – Die Funktion verstehen" : "Step 4 – Vital Purpose"}</h4>
            <div>
              <p>
                {isDe
                  ? "Warum muss das Herz regelmäßig schlagen? Welche Organe sind auf die Blutversorgung angewiesen?"
                  : "Why must blood circulate continuously, and what do organs receive from it?"}
              </p>
            </div>
          </div>
          <div className="step">
            <h4>{isDe ? "Lernschritt 5 – Selbstständig erklären" : "Step 5 – Explain Independently"}</h4>
            <div>
              <p>
                {isDe
                  ? "Kann der Schüler den Blutkreislauf mit eigenen Worten beschreiben? LANOS AI unterstützt ihn dabei mit gezielten Fragen und Hinweisen."
                  : "Explain blood circulation in your own words — LANOS evaluates your reasoning and coaches any missing link."}
              </p>
            </div>
          </div>
        </div>

        <h3 style={{ marginTop: 70 }}>
          {isDe ? "Individuelles Lerntempo" : "Adaptive Learning Pace"}
        </h3>
        <p>
          {isDe
            ? "Nicht jeder Schüler lernt gleich schnell. Deshalb passt LANOS AI die Lerninhalte an den jeweiligen Fortschritt an."
            : "Every learner moves at a different pace—LANOS adapts live with one tap."}
        </p>
        <p>
          {isDe
            ? "Wenn ein Thema schwierig ist, werden die Erklärungen vereinfacht. Wenn ein Schüler ein Thema bereits gut verstanden hat, können anspruchsvollere Fragen folgen."
            : "Simplify into everyday analogies when a topic feels tough, or deepen into analytical edge cases once mastered."}
        </p>
        <blockquote>
          {isDe
            ? "STUDY hilft dir, Wissen aufzubauen, statt nur Antworten auswendig zu lernen."
            : "STUDY helps you build real knowledge instead of memorizing answers."}
        </blockquote>
      </section>

      {/* 06 · One Connected Learning Intelligence */}
      <section id="intelligenz">
        <span className="k">06 · One Connected Learning Intelligence</span>
        <h2>
          {isDe ? (
            <>
              Drei Lernbereiche. Ein gemeinsames{" "}
              <span className="serif">Verständnis des Schülers.</span>
            </>
          ) : (
            <>
              Three learning modes. One shared{" "}
              <span className="serif">understanding of the student.</span>
            </>
          )}
        </h2>
        <p className="lead">
          {isDe
            ? "THINK, EXAM und STUDY sind keine voneinander getrennten Werkzeuge. Sie sind miteinander verbunden."
            : "THINK, EXAM, and STUDY are powered by one 10-agent orchestration architecture."}
        </p>
        <p>
          {isDe
            ? "LANOS AI entwickelt ein gemeinsames Lernprofil, das relevante Informationen über den Lernfortschritt zusammenführt."
            : "Every challenge, exam, and study reflection enriches a unified, private student profile."}
        </p>
        <div className="cols four">
          <div>
            <span className="n">Understand</span>
            <h4>{isDe ? "Verstehen" : "Understand"}</h4>
            <p>{isDe ? "LANOS AI erkennt das Thema, das Lernniveau und das Lernziel des Schülers." : "Detects exact topic, language, age, class level, and curriculum intent."}</p>
          </div>
          <div>
            <span className="n">Challenge</span>
            <h4>{isDe ? "Herausfordern" : "Challenge"}</h4>
            <p>{isDe ? "Der Schüler erhält passende Denkaufgaben, Prüfungen oder Lerninhalte." : "Generates calibrated thinking challenges, structured exams, or guided study steps."}</p>
          </div>
          <div>
            <span className="n">Detect</span>
            <h4>{isDe ? "Erkennen" : "Detect"}</h4>
            <p>{isDe ? "LANOS AI identifiziert mögliche Wissenslücken, wiederkehrende Fehler und Schwierigkeiten beim Verständnis." : "Pinpoints conceptual gaps, recurring errors, and weak reasoning patterns."}</p>
          </div>
          <div>
            <span className="n">Adapt</span>
            <h4>{isDe ? "Anpassen" : "Adapt"}</h4>
            <p>{isDe ? "Schwierigkeit, Lernschritte und Hinweise werden an den individuellen Fortschritt angepasst." : "Continuously tunes difficulty, hints, and study focus as mastery grows."}</p>
          </div>
        </div>

        <h3 style={{ marginTop: 70 }}>{isDe ? "Ein Beispiel" : "How It Connects"}</h3>
        <div className="steps">
          <div className="step">
            <h4>THINK</h4>
            <div>
              <p>{isDe ? "Ein Schüler bearbeitet eine Denkaufgabe im Bereich Mathematik. Er macht wiederholt Fehler bei Brüchen." : "A student works through a Maths thinking challenge and repeatedly misses fraction equivalence."}</p>
            </div>
          </div>
          <div className="step">
            <h4>{isDe ? "Erkennen" : "Detect"}</h4>
            <div>
              <p>{isDe ? "LANOS AI erkennt, dass die Grundlagen der Bruchrechnung möglicherweise noch nicht ausreichend verstanden wurden." : "LANOS flags fractions as a high-priority knowledge gap in the student profile."}</p>
            </div>
          </div>
          <div className="step">
            <h4>STUDY</h4>
            <div>
              <p>{isDe ? "Im STUDY-Bereich erhält der Schüler deshalb passende Grundlagen und Übungen." : "In STUDY mode, LANOS creates an age-calibrated step-by-step walkthrough targeting that exact gap."}</p>
            </div>
          </div>
          <div className="step">
            <h4>EXAM</h4>
            <div>
              <p>{isDe ? "Anschließend kann er im EXAM-Bereich sein Wissen erneut überprüfen. Wenn sich seine Ergebnisse verbessern, wird dies im Lernprofil sichtbar." : "In EXAM mode, the student verifies mastery and watches their retention score climb."}</p>
            </div>
          </div>
        </div>
        <p style={{ marginTop: 24 }}>
          {isDe
            ? "Das Ziel ist ein kontinuierlicher Lernprozess, der sich mit dem Schüler weiterentwickelt."
            : "The result is a continuous cognitive loop that evolves with the student."}
        </p>
      </section>

      {/* 07 · Personalisiertes Lernen */}
      <section id="personal">
        <span className="k">{isDe ? "07 · Personalisiertes Lernen" : "07 · Personalized Learning"}</span>
        <h2>
          {isDe ? (
            <>
              Jeder Mensch denkt und lernt <span className="serif">anders.</span>
            </>
          ) : (
            <>
              Every young mind thinks and learns <span className="serif">differently.</span>
            </>
          )}
        </h2>
        <p className="lead">
          {isDe
            ? "Einige Schüler verstehen neue Themen sehr schnell. Andere benötigen mehr Beispiele, Wiederholungen oder zusätzliche Erklärungen."
            : "An 8-year-old in Class 3 and a 17-year-old preparing for Abitur or Class 12 need completely different explanations, vocabulary, and depth."}
        </p>
        <p>
          {isDe
            ? "Eine gute Lernplattform sollte diese Unterschiede berücksichtigen. LANOS AI berücksichtigt Alter, Klasse, Sprache und den individuellen Lernfortschritt."
            : "LANOS AI adapts automatically to exact age (6–19), school class/grade, education system, preferred world language, and live performance."}
        </p>
        <h3 style={{ marginTop: 40 }}>
          {isDe ? "Was kann LANOS AI berücksichtigen?" : "What LANOS AI Calibrates Automatically"}
        </h3>
        <ul className="chips">
          {(isDe
            ? [
                "Alter (6–19 Jahre)",
                "Klasse & Schulform",
                "Alle Weltsprachen",
                "Bisherige Prüfungsergebnisse",
                "Häufige Fehler",
                "Noch offene Wissenslücken",
                "Individuelle Fortschritte",
              ]
            : [
                "Exact Age (6–19)",
                "Class / Grade & Board",
                "All World Languages",
                "Past Exam Performance",
                "Recurring Misconceptions",
                "Open Knowledge Gaps",
                "Longitudinal Retention",
              ]
          ).map((chip) => (
            <li key={chip}>{chip}</li>
          ))}
        </ul>
      </section>

      {/* 08 · Was LANOS AI anders macht */}
      <section id="anders">
        <span className="k">{isDe ? "08 · Was LANOS AI anders macht" : "08 · What Makes LANOS AI Different"}</span>
        <h2>
          {isDe ? (
            <>
              Eine andere Rolle für <span className="serif">künstliche Intelligenz.</span>
            </>
          ) : (
            <>
              A better role for <span className="serif">artificial intelligence.</span>
            </>
          )}
        </h2>
        <table className="cmp">
          <thead>
            <tr>
              <th>{isDe ? "Gewöhnliche KI-Chatbots" : "Traditional AI Chatbots"}</th>
              <th>LANOS AI</th>
            </tr>
          </thead>
          <tbody>
            {(isDe
              ? [
                  ["Geben fertige Antworten", "Fördert eigene Antworten"],
                  ["Lösen Aufgaben direkt", "Führt durch Denkprozesse"],
                  ["Reagieren auf Fragen", "Stellt gezielte Denkfragen"],
                  ["Liefern oft dieselben Erklärungen", "Passt Inhalte an Alter, Klasse & Sprache an"],
                  ["Geben Ergebnisse aus", "Unterstützt echtes Verständnis"],
                  ["Konzentrieren sich auf Antworten", "Konzentriert sich auf Lernentwicklung"],
                ]
              : [
                  ["Hand out ready-made answers", "Trains students to form their own answers"],
                  ["Solve homework directly", "Guides structured Socratic reasoning"],
                  ["Passively respond to prompts", "Asks diagnostic critical-thinking questions"],
                  ["Give generic one-size responses", "Calibrates to exact age, class, board & language"],
                  ["Optimize for instant output", "Optimizes for lasting conceptual understanding"],
                  ["Focus on answers", "Focuses on human intellectual growth"],
                ]
            ).map(([left, right]) => (
              <tr key={left}>
                <td>{left}</td>
                <td>{right}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* 09 · Für wen ist LANOS AI */}
      <section id="fuer-wen">
        <span className="k">{isDe ? "09 · Für wen ist LANOS AI?" : "09 · Who Is LANOS AI For?"}</span>
        <h2>
          {isDe ? (
            <>
              Entwickelt für die nächste Generation von <span className="serif">Denkern.</span>
            </>
          ) : (
            <>
              Built for the next generation of <span className="serif">thinkers.</span>
            </>
          )}
        </h2>
        <p className="lead">
          {isDe
            ? "LANOS AI richtet sich an Schülerinnen und Schüler unter 20 Jahren. Die Plattform soll junge Menschen in unterschiedlichen Lernphasen unterstützen."
            : "Designed for students aged 6 to 19 across every school level and language."}
        </p>
        <div className="cols four">
          <div>
            <h3>{isDe ? "Für Schülerinnen und Schüler" : "For Students"}</h3>
            <p>{isDe ? "Du möchtest ein Thema besser verstehen?" : "Want to truly understand a tricky subject?"}</p>
            <p>{isDe ? "Du möchtest dich auf eine Prüfung vorbereiten?" : "Preparing for an upcoming exam?"}</p>
            <p>{isDe ? "Du möchtest deine eigenen Denkfähigkeiten trainieren?" : "Want to sharpen your reasoning?"}</p>
            <p><strong>{isDe ? "LANOS AI begleitet dich dabei." : "LANOS AI guides you step by step."}</strong></p>
          </div>
          <div>
            <h3>{isDe ? "Für Eltern" : "For Parents"}</h3>
            <p>{isDe ? "Sie möchten, dass Ihr Kind digitale Technologien sinnvoll nutzt?" : "Want AI to strengthen—not weaken—your child's thinking?"}</p>
            <p>{isDe ? "Sie möchten selbstständiges Lernen und kritisches Denken fördern?" : "With verifiable guardian consent and age-calibrated safety."}</p>
            <p><strong>{isDe ? "LANOS AI verfolgt genau diesen Ansatz." : "Built from day one for families."}</strong></p>
          </div>
          <div>
            <h3>{isDe ? "Für Lehrkräfte" : "For Teachers"}</h3>
            <p>{isDe ? "Sie möchten Schülerinnen und Schüler dazu ermutigen, selbstständig zu denken?" : "Encourage authentic student reasoning outside class."}</p>
            <p>{isDe ? "Sie möchten Wissenslücken erkennen und individuelle Lernprozesse unterstützen?" : "Identify misconceptions and support individual mastery."}</p>
            <p><strong>{isDe ? "LANOS AI kann eine ergänzende digitale Lernumgebung bieten." : "A pedagogy-first digital companion."}</strong></p>
          </div>
          <div>
            <h3>{isDe ? "Für Schulen" : "For Schools"}</h3>
            <p>{isDe ? "LANOS AI verfolgt das Ziel, moderne KI-Technologie mit pädagogisch sinnvollen Lernmethoden zu verbinden." : "Pair modern AI with responsible, GDPR-aligned pedagogy."}</p>
            <p>{isDe ? "Die Plattform kann langfristig eine Ergänzung zum schulischen Unterricht und zur individuellen Prüfungsvorbereitung sein." : "Supports multilingual classrooms and individualized exam prep."}</p>
          </div>
        </div>
        <blockquote>
          {isDe
            ? "LANOS AI ersetzt keine Lehrkräfte und keine Schule. Es unterstützt Lernende dabei, aktiver am eigenen Lernprozess teilzunehmen."
            : "LANOS AI does not replace teachers or schools. It empowers learners to take active ownership of their minds."}
        </blockquote>
      </section>

      {/* 10 · Lernen für die Zukunft */}
      <section id="zukunft">
        <span className="k">{isDe ? "10 · Lernen für die Zukunft" : "10 · Learning for the Future"}</span>
        <h2>
          {isDe ? (
            <>
              Wissen allein reicht <span className="serif">nicht aus.</span>
            </>
          ) : (
            <>
              Information alone is <span className="serif">not enough.</span>
            </>
          )}
        </h2>
        <p className="lead">{isDe ? "Die Welt verändert sich." : "The world is changing fast."}</p>
        <p>
          {isDe
            ? "Neue Technologien entstehen. Informationen sind jederzeit verfügbar. Künstliche Intelligenz wird in immer mehr Lebens- und Arbeitsbereichen eingesetzt."
            : "Information is everywhere—what sets the next generation apart is how sharply they reason, question, and create."}
        </p>
        <div className="skills">
          {(isDe
            ? [
                "Kritisches Denken",
                "Problemlösungsfähigkeit",
                "Kreativität",
                "Selbstständigkeit",
                "Analytisches Denken",
                "Kommunikationsfähigkeit",
                "Anpassungsfähigkeit",
                "Verantwortungsbewusster Umgang mit Technologie",
              ]
            : [
                "Critical Thinking",
                "Problem Solving",
                "Creativity",
                "Independence",
                "Analytical Reasoning",
                "Clear Communication",
                "Adaptability",
                "Responsible AI Literacy",
              ]
          ).map((s) => (
            <span key={s}>{s}</span>
          ))}
        </div>
      </section>

      {/* 11 · Privatsphäre und Sicherheit */}
      <section id="datenschutz">
        <div className="panel">
          <span className="k">{isDe ? "11 · Privatsphäre und Sicherheit" : "11 · Privacy & Child Safety"}</span>
          <h2>
            {isDe ? (
              <>
                Vertrauen gehört zur Grundlage des{" "}
                <span className="serif">digitalen Lernens.</span>
              </>
            ) : (
              <>
                Trust is the foundation of <span className="serif">student learning.</span>
              </>
            )}
          </h2>
          <p className="lead">
            {isDe
              ? "LANOS AI wird für junge Menschen entwickelt. Deshalb müssen Datenschutz und Sicherheit von Anfang an berücksichtigt werden."
              : "Built specifically for learners under 20 with EU GDPR hosting, strict session security, and verifiable parental consent."}
          </p>
          <ul className="list">
            <li>
              <b>{isDe ? "Datenschutz nach europäischen Standards (EU Frankfurt)" : "European GDPR Standards (EU Frankfurt Hosting)"}</b>
              {isDe
                ? "Datenbank und Sicherheitsinfrastruktur laufen in europäischen Rechenzentren (Frankfurt) mit vollständigem GDPR-Datenexport und Kontolöschung."
                : "Database and Redis security layers run in EU Frankfurt with full GDPR JSON export and account deletion."}
            </li>
            <li>
              <b>{isDe ? "Schutz persönlicher Daten" : "Data Minimization & Isolation"}</b>
              {isDe
                ? "Es werden nur die Daten verarbeitet, die für die jeweiligen Lernfunktionen erforderlich sind."
                : "Only essential educational data is stored; every student record is strictly isolated per account."}
            </li>
            <li>
              <b>{isDe ? "Sichere Kommunikation & Kontoschutz" : "Encrypted Communication & Account Protection"}</b>
              {isDe
                ? "Verschlüsselte HTTPS-Übertragung, sichere Passwort-Hashes, Brute-Force-Schutz, CSRF-Prüfung und Geräte-Sitzungsverwaltung."
                : "HTTPS encryption, scrypt password hashing, brute-force lockout, CSRF verification, and active-device session revocation."}
            </li>
            <li>
              <b>{isDe ? "Altersgerechte Inhalte" : "Age- & Class-Calibrated Safety"}</b>
              {isDe
                ? "Lerninhalte, Beispiele und KI-Sicherheitsfilter werden gezielt auf das Alter und die Klassenstufe angepasst."
                : "Strict child-safety AI filters and cognitive calibration matched to age (6–19) and school class."}
            </li>
            <li>
              <b>{isDe ? "Eltern und Erziehungsberechtigte" : "Verifiable Parental / Guardian Consent"}</b>
              {isDe
                ? "Für Jugendliche unter 16 Jahren wird eine nachweisbare Einwilligung der Eltern bzw. Erziehungsberechtigten über einen sicheren Bestätigungslink eingeholt."
                : "Students under 16 require a guardian email and verifiable one-time approval link under GDPR Art. 8."}
            </li>
          </ul>
          <blockquote>
            {isDe
              ? "Unser Grundsatz: Technologie muss Menschen unterstützen und ihre Privatsphäre respektieren."
              : "Our principle: technology must elevate human minds and fiercely protect their privacy."}
          </blockquote>
        </div>
      </section>

      {/* 12 · Unsere Vision */}
      <section id="vision">
        <span className="k">{isDe ? "12 · Unsere Vision" : "12 · Our Vision"}</span>
        <h2>
          {isDe ? (
            <>
              Eine Generation, die nicht nur Antworten kennt, sondern selbst{" "}
              <span className="serif">Lösungen findet.</span>
            </>
          ) : (
            <>
              A generation that doesn&apos;t just copy answers, but{" "}
              <span className="serif">discovers solutions.</span>
            </>
          )}
        </h2>
        <div className="split">
          <div>
            <p className="lead">
              {isDe
                ? "Wir glauben, dass die Zukunft nicht allein denjenigen gehört, die schnell Informationen finden."
                : "The future will not belong to those who merely fetch information fastest."}
            </p>
            <p>
              {isDe
                ? "Sie gehört auch denjenigen, die Informationen verstehen, kritisch hinterfragen und neue Lösungen entwickeln können."
                : "It belongs to learners who question deeply, connect ideas, and invent original solutions."}
            </p>
            <p>
              {isDe
                ? "Wir möchten eine Lernumgebung schaffen, in der Schüler nicht nur konsumieren, sondern aktiv denken."
                : "We are building an environment where students actively think rather than passively consume."}
            </p>
          </div>
          <div>
            <p>
              {isDe
                ? "In der Fehler nicht einfach als schlechte Ergebnisse betrachtet werden, sondern als Möglichkeiten, etwas Neues zu lernen."
                : "Where mistakes aren't labels of failure, but precise signals for guided growth."}
            </p>
            <p>
              {isDe
                ? "In der künstliche Intelligenz nicht anstelle des Menschen denkt, sondern den Menschen dabei unterstützt, sein eigenes Potenzial zu entfalten."
                : "Where AI amplifies human intelligence instead of replacing it."}
            </p>
            <p>
              <strong>
                {isDe ? "Das ist die Vision von LANOS AI." : "That is the vision of LANOS AI."}
              </strong>
            </p>
          </div>
        </div>
        <blockquote>
          {isDe
            ? "Wir entwickeln nicht einfach eine weitere KI-Anwendung. Wir möchten einen neuen Ansatz für das Lernen mit künstlicher Intelligenz schaffen."
            : "We are not building just another AI app. We are creating a new standard for learning with AI."}
        </blockquote>
      </section>

      {/* 13 · Warteliste (Real Postgres-Backed Form) + Direct App Entry */}
      <section id="warteliste" style={{ textAlign: "center" }}>
        <span className="k">
          {isDe ? "13 · LANOS AI kommt nach Deutschland & weltweit" : "13 · LANOS AI — Germany & Worldwide"}
        </span>
        <h2 style={{ marginLeft: "auto", marginRight: "auto" }}>
          {isDe ? (
            <>
              Die Zukunft des Lernens beginnt <span className="serif">hier.</span>
            </>
          ) : (
            <>
              The future of learning starts <span className="serif">here.</span>
            </>
          )}
        </h2>
        <p className="lead" style={{ marginLeft: "auto", marginRight: "auto" }}>
          {isDe
            ? "Starte direkt in der LANOS Web-App oder trag dich für Schul- und Community-Updates in unsere Warteliste ein."
            : "Launch the live LANOS Web App immediately or join our community & school rollout waitlist."}
        </p>

        <div style={{ margin: "28px 0 36px", display: "flex", justifyContent: "center", gap: 12, flexWrap: "wrap" }}>
          <Link className="btn" href="/app">
            {isDe ? "LANOS App jetzt öffnen" : "Open LANOS App Now"}
          </Link>
        </div>

        <p className="lead" style={{ margin: "12px auto 0" }}>
          <strong>
            {isDe
              ? "Sei von Anfang an dabei. Werde Teil der LANOS AI-Community."
              : "Be part of LANOS AI from the beginning."}
          </strong>
        </p>
        <p style={{ margin: "10px auto 24px" }}>
          {isDe
            ? "Melde dich für unsere Warteliste an und erfahre als Erster von neuen Funktionen und Schulzugängen."
            : "Sign up below to hear first about German & international school rollouts."}
        </p>

        <form className="waitlist-form" onSubmit={handleWaitlistSubmit}>
          <input
            type="email"
            required
            value={waitlistEmail}
            onChange={(e) => setWaitlistEmail(e.target.value)}
            placeholder={isDe ? "Deine E-Mail-Adresse" : "Your email address"}
            aria-label={isDe ? "E-Mail-Adresse für Warteliste" : "Waitlist email address"}
          />
          <select
            value={waitlistRole}
            onChange={(e) =>
              setWaitlistRole(e.target.value as "student" | "parent" | "teacher" | "school")
            }
            aria-label={isDe ? "Rolle auswählen" : "Select role"}
          >
            <option value="student">{isDe ? "Schüler:in" : "Student"}</option>
            <option value="parent">{isDe ? "Eltern" : "Parent"}</option>
            <option value="teacher">{isDe ? "Lehrkraft" : "Teacher"}</option>
            <option value="school">{isDe ? "Schule" : "School"}</option>
          </select>
          <button type="submit" className="btn" disabled={waitlistSubmitting}>
            {waitlistSubmitting
              ? isDe
                ? "Wird gespeichert…"
                : "Saving…"
              : isDe
              ? "Auf die Warteliste"
              : "Join Waitlist"}
          </button>
        </form>

        {waitlistMessage && (
          <p style={{ margin: "18px auto 0", color: "#86efac", fontSize: 15 }}>
            {waitlistMessage}
          </p>
        )}
        {waitlistError && (
          <p style={{ margin: "18px auto 0", color: "#fca5a5", fontSize: 15 }}>{waitlistError}</p>
        )}
      </section>

      {/* 14 · FAQ */}
      <section id="faq">
        <span className="k">
          {isDe ? "14 · Häufig gestellte Fragen (FAQ)" : "14 · Frequently Asked Questions"}
        </span>
        <h2>
          {isDe ? (
            <>
              Häufig gestellte <span className="serif">Fragen.</span>
            </>
          ) : (
            <>
              Frequently asked <span className="serif">questions.</span>
            </>
          )}
        </h2>
        {(isDe
          ? [
              [
                "Was ist LANOS AI?",
                "LANOS AI ist ein KI-gestützter Lernbegleiter für Schülerinnen und Schüler unter 20 Jahren. Die Plattform unterstützt eigenständiges Denken, kritisches Denken und selbstständiges Lernen in allen Sprachen.",
              ],
              [
                "Ist LANOS AI ein normaler KI-Chatbot?",
                "Nein. LANOS AI ist nicht darauf ausgelegt, einfach fertige Antworten zu liefern. Die Plattform begleitet Schüler durch Denkaufgaben, Lernschritte und Prüfungen.",
              ],
              [
                "Wie funktioniert THINK?",
                "THINK erstellt aus einer Frage oder einem Thema eine Denkaufgabe mit vier Antwortmöglichkeiten. Schüler wählen eine Antwort und werden anschließend dazu angeregt, ihre Entscheidung zu begründen.",
              ],
              [
                "Was kann ich mit EXAM machen?",
                "Mit EXAM können Schüler Prüfungen mit 10, 15 oder 20 Multiple-Choice-Fragen erstellen. Nach der Prüfung erhalten sie eine detaillierte Auswertung und persönliche Lernempfehlungen.",
              ],
              [
                "Was bietet STUDY?",
                "STUDY erstellt strukturierte 10-Schritte-Lernwege mit Grundlagen, wichtigen Begriffen, Beispielen, Übungen, Selbstbewertung und einem abschließenden Wissenstest.",
              ],
              [
                "Unterstützt LANOS AI meine Sprache, mein Alter und meine Klasse?",
                "Ja! LANOS AI unterstützt alle Weltsprachen (inkl. automatischer Spracherkennung) und passt Wortschatz, Tiefe und Beispiele genau an dein Alter (6–19 Jahre) und deine Klassenstufe an.",
              ],
              [
                "Gibt LANOS AI niemals Antworten?",
                "LANOS AI vermeidet es, Lösungen sofort vorwegzunehmen. Stattdessen werden Hinweise und Erklärungen schrittweise angeboten. Nach aktivem Nachdenken wird die vollständige Erklärung freigeschaltet.",
              ],
              [
                "Wie geht LANOS AI mit Daten von Minderjährigen um?",
                "Datenschutz und Sicherheit stehen an erster Stelle: Hosting in der EU (Frankfurt), Datenminimierung, verschlüsselte Kommunikation, verifizierbare Einwilligung der Eltern unter 16 Jahren und vollständiger GDPR-Datenexport.",
              ],
            ]
          : [
              [
                "What is LANOS AI?",
                "LANOS AI is an AI-powered independent thinking and learning companion built for students under 20, supporting all world languages and calibrated to exact age and school class.",
              ],
              [
                "Is LANOS AI a regular AI chatbot?",
                "No. LANOS AI never acts as a copy-and-paste answer generator. It trains students through 4-option thinking challenges, structured exams, and 10-step guided discovery.",
              ],
              [
                "How does THINK work?",
                "THINK turns any question or topic into a 4-option challenge with the correct answer hidden server-side. Students reason through choices, explain their logic, and receive progressive Socratic hints.",
              ],
              [
                "What can I do in EXAM?",
                "Generate 10, 15, or 20-question exams on any school topic, take them with a timer, and receive deterministic grading plus cognitive gap analysis linked directly to STUDY mode.",
              ],
              [
                "How does STUDY help me learn?",
                "STUDY creates a 10-part guided pathway (fundamentals, terms, step-by-step logic, examples, exercises, own-words self-assessment, and a knowledge check) with one-tap Simplify or Go Deeper adaptation.",
              ],
              [
                "Does LANOS AI support my language, age, and class?",
                "Yes—choose Auto-detect or any world language (German, English, Hindi, Malayalam, Arabic, Spanish, Japanese, and more). Every output adapts to your exact age (6–19) and grade level.",
              ],
              [
                "How does LANOS AI protect minors' data?",
                "EU Frankfurt Postgres & Redis infrastructure, strict per-student isolation, verifiable guardian consent for under-16 learners, encrypted HTTPS, and GDPR data export/deletion.",
              ],
            ]
        ).map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </section>

      {/* Final Atmospheric CTA */}
      <div className="final">
        <img className="lg" src="/brand/lanos-mark.png" alt="" />
        <h2>
          {isDe ? (
            <>
              Denk selbst. Verstehe mehr. <span className="serif">Lerne besser.</span>
            </>
          ) : (
            <>
              Think deeply. Understand more. <span className="serif">Learn better.</span>
            </>
          )}
        </h2>
        <p>
          {isDe
            ? "LANOS AI – Die KI, die dich selbst denken lässt."
            : "LANOS AI – The AI that lets you think for yourself."}
        </p>
        <div style={{ display: "flex", justifyContent: "center", gap: 14, flexWrap: "wrap" }}>
          <Link className="btn" href="/app">
            {isDe ? "LANOS App starten" : "Launch LANOS App"}
          </Link>
          <a className="btn ghost" href="#warteliste">
            {isDe ? "Auf die Warteliste" : "Join Waitlist"}
          </a>
        </div>
      </div>

      <div className="giant" aria-hidden="true">
        <img src="/brand/lanos-wordmark.png" alt="" />
      </div>

      <footer>
        <a className="wmk" href="#top">
          <img className="blend" src="/brand/lanos-wordmark.png" alt="LANOS" />
          <span>AI</span>
        </a>
        <span>
          {isDe
            ? "KI für menschliche Intelligenz · Deutschland & weltweit"
            : "AI for Human Intelligence · Germany & Worldwide"}
        </span>
      </footer>
    </div>
  );
}
