const nav = document.getElementById("nav");
const view = document.getElementById("view");
const sidebarFoot = document.getElementById("sidebar-foot");

const study = {
  scope: "",
  card: 0,
  flipped: false,
  trail: [],
  revealId: "",
  known: new Set(),
  cardPicked: [],
  cardLocked: false,
  quiz: 0,
  picked: [],
  locked: false,
  correct: 0,
  ticket: null,
  block: "",
  order: null,
  repeats: new Set(),
};

let renderToken = 0;

function ruCount(count, one, few, many) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  const word = mod10 === 1 && mod100 !== 11 ? one : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? few : many;
  return `${count} ${word}`;
}

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function parseRoute() {
  const parts = (location.hash || "#/")
    .replace(/^#/, "")
    .split("/")
    .filter(Boolean);
  if (parts[0] !== "course" || !parts[1]) return { name: "home" };
  if (!parts[2]) return { name: "course", courseId: decodeURIComponent(parts[1]) };
  return {
    name: "topic",
    courseId: decodeURIComponent(parts[1]),
    topicId: decodeURIComponent(parts[2]),
    section: parts[3] || "hub",
    noteId: parts[4] ? decodeURIComponent(parts.slice(4).join("/")) : "",
  };
}

function courseHref(courseId) {
  return `#/course/${encodeURIComponent(courseId)}`;
}

function topicHref(courseId, topicId, section) {
  const base = `#/course/${encodeURIComponent(courseId)}/${encodeURIComponent(topicId)}`;
  return section ? `${base}/${section}` : base;
}

function rememberScope(route) {
  const scope = `${route.courseId}/${route.topicId}`;
  if (study.scope === scope) return;
  study.scope = scope;
  study.card = 0;
  study.flipped = false;
  study.trail = [];
  study.revealId = "";
  study.known = loadKnown(scope);
  study.cardPicked = [];
  study.cardLocked = false;
  study.quiz = 0;
  study.picked = [];
  study.locked = false;
  study.correct = 0;
  study.ticket = null;
  study.block = "";
  study.order = null;
  study.repeats = new Set();
}

function drawNav(route, course, topic) {
  const items = [{ href: "#/", label: "Курсы", active: route.name === "home" }];
  if (course) {
    items.push({
      href: courseHref(course.id),
      label: course.title,
      active: route.name === "course",
    });
  }
  if (topic) {
    const sections = [
      ["hub", "Обзор темы"],
      ["knowledge", "База знаний"],
      ["cards", "Карточки"],
      ["tests", "Тесты"],
      ["tickets", "Билеты"],
    ];
    sections.forEach(([id, label]) => {
      items.push({
        href: topicHref(course.id, topic.id, id === "hub" ? "" : id),
        label,
        active: route.section === id,
      });
    });
  }
  nav.innerHTML = items
    .map(
      (item) =>
        `<a class="nav-link${item.active ? " is-active" : ""}" href="${item.href}">${esc(item.label)}</a>`
    )
    .join("");
  sidebarFoot.textContent = topic ? `${topic.kind || "Тема"} · ${topic.title}` : "Курсы, коллоквиумы, экзамены";
}

function pageHead(eyebrow, title, hint) {
  return `
    <header class="page-head">
      <p class="eyebrow">${esc(eyebrow)}</p>
      <h1>${esc(title)}</h1>
      ${hint ? `<p class="lede">${esc(hint)}</p>` : ""}
    </header>`;
}

function renderBlocks(blocks) {
  return (blocks || [])
    .map((block) => {
      if (block.type === "h") return `<h2>${esc(block.text)}</h2>`;
      if (block.type === "ul") {
        return `<ul>${(block.items || []).map((item) => `<li>${esc(item)}</li>`).join("")}</ul>`;
      }
      if (block.type === "note") return `<p class="callout">${esc(block.text)}</p>`;
      if (block.type === "img" && block.src) {
        const caption = block.caption ? `<figcaption>${esc(block.caption)}</figcaption>` : "";
        return `<figure class="figure"><img src="${esc(block.src)}" alt="${esc(block.caption || "Схема из методички")}">${caption}</figure>`;
      }
      return `<p>${esc(block.text)}</p>`;
    })
    .join("");
}

function emptyState(title, text) {
  return `
    <div class="empty">
      <p class="empty-title">${esc(title)}</p>
      <p class="empty-text">${esc(text)}</p>
    </div>`;
}

function drawHome(catalog) {
  const courses = catalog.courses || [];
  const tiles = courses.length
    ? courses
        .map(
          (course) => `
          <a class="tile" href="${courseHref(course.id)}">
            <span class="kind">Курс</span>
            <span class="tile-label">${esc(course.title)}</span>
            <span class="tile-hint">${esc(course.summary)}</span>
          </a>`
        )
        .join("")
    : emptyState("Курсов пока нет", "Добавьте курс в content/catalog.json и папку content/courses.");
  view.innerHTML = `
    ${pageHead("Кабинет", "Курсы", "Каждый курс собирает свои коллоквиумы и экзамены. Внутри темы — конспект, карточки, тест и билеты.")}
    <section class="tiles">${tiles}</section>`;
}

function drawCourse(course) {
  const topics = course.topics || [];
  const tiles = topics.length
    ? topics
        .map(
          (topic) => `
          <a class="tile" href="${topicHref(course.id, topic.id)}">
            <span class="kind">${esc(topic.kind || "Тема")}</span>
            <span class="tile-label">${esc(topic.title)}</span>
            <span class="tile-hint">${esc(topic.summary)}</span>
          </a>`
        )
        .join("")
    : emptyState("Тем пока нет", "Добавьте тему в course.json и папку с материалами.");
  view.innerHTML = `
    ${pageHead("Курс", course.title, course.summary)}
    <section class="tiles">${tiles}</section>`;
}

function drawHub(course, topic, materials) {
  const sections = [
    ["knowledge", "База знаний", materials.notes.length, "Конспекты этой темы"],
    ["cards", "Карточки", materials.cards.length + materials.questions.length, materials.blocks.length ? "Вопросы по блокам. Выученные можно скрыть" : "Конспект и вопросы теста. Выученные можно скрыть"],
    ["tests", "Тесты", materials.questions.length, materials.blocks.length ? "Вопросы по блокам, с проверкой ответа" : "Вопросы с вариантами ответа"],
    ["tickets", "Билеты", materials.tickets.length, "Устные вопросы и опора для ответа"],
  ];
  view.innerHTML = `
    ${pageHead(topic.kind || "Тема", topic.title, topic.summary)}
    <p class="crumb"><a href="${courseHref(course.id)}">${esc(course.title)}</a></p>
    <section class="tiles">
      ${sections
        .map(
          ([id, label, count, hint]) => `
          <a class="tile" href="${topicHref(course.id, topic.id, id)}">
            <span class="tile-count">${count}</span>
            <span class="tile-label">${label}</span>
            <span class="tile-hint">${hint}</span>
          </a>`
        )
        .join("")}
    </section>`;
}

function drawKnowledge(course, topic, materials, noteId) {
  const back = topicHref(course.id, topic.id, "knowledge");
  const note = materials.notes.find((item) => item.id === noteId);
  if (note) {
    view.innerHTML = `
      <a class="back" href="${back}">Все записи</a>
      <article class="article">
        <p class="eyebrow">${esc(topic.title)}</p>
        <h1>${esc(note.title)}</h1>
        <p class="lede">${esc(note.lead)}</p>
        ${renderBlocks(note.blocks)}
      </article>`;
    return;
  }
  const list = materials.notes.length
    ? `<ol class="notes">${materials.notes
        .map(
          (item, index) => `
          <li>
            <a class="note-link" href="${back}/${encodeURIComponent(item.id)}">
              <span class="note-num">${String(index + 1).padStart(2, "0")}</span>
              <span>
                <span class="note-title">${esc(item.title)}</span>
                <span class="note-lead">${esc(item.lead || "")}</span>
              </span>
            </a>
          </li>`
        )
        .join("")}</ol>`
    : emptyState("Записей пока нет", "Положите конспекты в notes.json этой темы.");
  view.innerHTML = `
    ${pageHead(topic.title, "База знаний", "Записи только этой темы.")}
    ${list}`;
}

function loadKnown(scope) {
  try {
    const parsed = JSON.parse(localStorage.getItem(`doctor-known:${scope}`) || "[]");
    return new Set(Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string") : []);
  } catch (error) {
    return new Set();
  }
}

function saveKnown(scope, known) {
  localStorage.setItem(`doctor-known:${scope}`, JSON.stringify([...known]));
}

function questionCard(item, index) {
  const answers = answerList(item);
  const options = item.options || [];
  const correct = answers.map((optionIndex) => options[optionIndex]).filter(Boolean);
  const why = item.theory || item.explain || "";
  return {
    id: `q:${index}:${item.q}`,
    front: item.q,
    back: why ? `Верно: ${correct.join("; ")}\n\n${why}` : `Верно: ${correct.join("; ")}`,
    topic: "Контроль",
    options,
    answers,
    theory: why,
  };
}

function clearCardAnswer() {
  study.cardPicked = [];
  study.cardLocked = false;
}

function studyDeck(materials, block) {
  const from = block ? block.from - 1 : 0;
  const to = block ? block.to : materials.questions.length;
  const tags = block ? new Set(block.cards || []) : null;
  const notes = materials.cards
    .map((card, index) => ({
      id: card.id || `c:${index}:${card.front}`,
      front: card.front,
      back: card.back,
      topic: card.topic || "",
    }))
    .filter((card) => !tags || tags.has(card.topic));
  const questions = materials.questions.slice(from, to).map((item, offset) => questionCard(item, from + offset));
  return questions.concat(notes);
}

function openStudyBlock(id) {
  if (study.block === id) return;
  study.block = id;
  study.card = 0;
  study.flipped = false;
  study.trail = [];
  study.revealId = "";
  study.order = null;
  study.repeats = new Set();
  clearCardAnswer();
  study.quiz = 0;
  study.picked = [];
  study.locked = false;
  study.correct = 0;
}

function drawBlockPicker(course, topic, materials, section) {
  study.block = "";
  const heading = section === "tests" ? "Тест" : "Карточки";
  const hint = section === "tests"
    ? "Выберите блок. Внутри только его вопросы, в том же порядке, что в файле."
    : "Выберите блок. Так не нужно учить все вопросы сразу.";
  const tiles = materials.blocks
    .map((block) => {
      const questions = block.to - block.from + 1;
      const deck = section === "tests"
        ? materials.questions.slice(block.from - 1, block.to)
        : studyDeck(materials, block);
      const hidden = section === "tests" ? 0 : deck.filter((card) => study.known.has(card.id)).length;
      const left = deck.length - hidden;
      const shorts = section === "cards" ? deck.length - questions : 0;
      const hint = `${block.lead || ""} ${ruCount(questions, "вопрос", "вопроса", "вопросов")}${shorts ? ` и ${ruCount(shorts, "короткая карточка", "короткие карточки", "коротких карточек")}` : ""}.${hidden ? ` Выучено ${hidden}.` : ""}`;
      return `
        <a class="tile is-block" href="${topicHref(course.id, topic.id, section)}/${encodeURIComponent(block.id)}">
          <span class="tile-count">${left}</span>
          <span class="tile-label">${esc(block.title)}</span>
          <span class="tile-hint">${esc(hint)}</span>
        </a>`;
    })
    .join("");
  view.innerHTML = `
    ${pageHead(topic.title, heading, hint)}
    <section class="tiles">${tiles}</section>`;
}

function releaseDeck(known, deck) {
  deck.forEach((card) => known.delete(card.id));
  saveKnown(study.scope, known);
  study.order = null;
  study.repeats = new Set();
}

function ensureOrder(visible) {
  const ids = visible.map((card) => card.id);
  const idSet = new Set(ids);
  if (!Array.isArray(study.order)) {
    study.order = ids.slice();
    study.card = 0;
  } else {
    const kept = study.order.filter((id) => idSet.has(id));
    const keptSet = new Set(kept);
    study.order = kept.concat(ids.filter((id) => !keptSet.has(id)));
  }
  if (study.revealId && idSet.has(study.revealId)) {
    study.order = study.order.filter((id) => id !== study.revealId);
    study.order.splice(Math.min(study.card, study.order.length), 0, study.revealId);
    study.revealId = "";
  }
  if (!study.order.length) return null;
  study.card = Math.min(Math.max(study.card, 0), study.order.length - 1);
  return visible.find((card) => card.id === study.order[study.card]) || visible[0];
}

function buryCurrent() {
  const order = study.order;
  const pos = study.card;
  const id = order[pos];
  if (!id || order.length < 2) {
    study.repeats.add(id);
    return;
  }
  const rest = order.filter((_, index) => index !== pos);
  const nextIndex = pos % rest.length;
  const upcoming = rest.slice(nextIndex).concat(rest.slice(0, nextIndex));
  upcoming.splice(Math.min(5, upcoming.length), 0, id);
  study.order = upcoming;
  study.card = 0;
  study.repeats.add(id);
}

function drawCards(course, topic, materials, blockId) {
  if (materials.blocks.length && !materials.blocks.some((block) => block.id === blockId)) {
    drawBlockPicker(course, topic, materials, "cards");
    return;
  }
  const block = materials.blocks.find((item) => item.id === blockId) || null;
  if (block) openStudyBlock(block.id);
  const deck = studyDeck(materials, block);
  const back = block ? `<a class="back" href="${topicHref(course.id, topic.id, "cards")}">Все блоки</a>` : "";
  if (!deck.length) {
    view.innerHTML = `
      ${back}
      ${pageHead(topic.title, "Карточки", "")}
      ${emptyState("Карточек пока нет", "Добавьте их в cards.json этой темы.")}`;
    return;
  }
  const known = study.known instanceof Set ? study.known : new Set();
  study.known = known;
  const visible = deck.filter((card) => !known.has(card.id));
  if (!visible.length) {
    view.innerHTML = `
      ${back}
      ${pageHead(block ? block.title : topic.title, "Карточки", "Все карточки этого блока отмечены как выученные.")}
      <section class="panel result">
        <p class="result-score">${deck.length}</p>
        <p>Они скрыты и больше не попадаются.</p>
        <div class="row">
          <button class="btn" type="button" id="card-prev" ${study.trail.length ? "" : "disabled"}>Назад</button>
          <button class="btn" type="button" id="cards-reset">Вернуть все карточки</button>
        </div>
      </section>`;
    document.getElementById("cards-reset").addEventListener("click", () => {
      releaseDeck(known, deck);
      study.card = 0;
      study.trail = [];
      study.flipped = false;
      clearCardAnswer();
      render();
    });
    document.getElementById("card-prev").addEventListener("click", () => {
      const previous = study.trail.pop();
      if (!previous) return;
      known.delete(previous);
      saveKnown(study.scope, known);
      study.revealId = previous;
      study.flipped = false;
      clearCardAnswer();
      render();
    });
    return;
  }
  const card = ensureOrder(visible);
  if (!card) return;
  const hiddenHere = deck.length - visible.length;
  const again = study.repeats instanceof Set && study.repeats.has(card.id);
  const compact = card.front.length > 180 ? " is-compact" : "";
  const choice = Array.isArray(card.options) && card.options.length > 0;
  const answers = card.answers || [];
  const multi = answers.length > 1;
  const picked = Array.isArray(study.cardPicked) ? study.cardPicked : [];
  const locked = Boolean(study.cardLocked);
  const right = locked && sameAnswers(picked, answers);
  const choiceBlock = choice
    ? `<p class="quiz-prompt">${esc(card.front)}</p>
       <div class="quiz-options">
         ${card.options
           .map((option, optionIndex) => {
             let cls = "";
             if (locked && answers.includes(optionIndex)) cls = " is-right";
             else if (locked && picked.includes(optionIndex)) cls = " is-wrong";
             else if (!locked && picked.includes(optionIndex)) cls = " is-picked";
             return `<button type="button" class="option${cls}" data-index="${optionIndex}" ${locked ? "disabled" : ""}>${esc(option)}</button>`;
           })
           .join("")}
       </div>
       ${locked && !right && card.theory ? `<section class="theory"><p class="theory-kicker">Почему так</p><p>${esc(card.theory)}</p></section>` : ""}
       ${!locked && multi ? `<div class="row"><button class="btn btn-primary" type="button" id="card-check">Проверить</button></div>` : ""}`
    : `<button class="flashcard${study.flipped ? " is-flipped" : ""}" type="button" id="flashcard" aria-pressed="${study.flipped}">
         <span class="flash-side" data-side="front">
           <span class="flash-kicker">Вопрос</span>
           <span class="flash-text${compact}">${esc(card.front)}</span>
         </span>
         <span class="flash-side" data-side="back">
           <span class="flash-kicker">Ответ</span>
           <span class="flash-text flash-text-answer${compact}">${esc(card.back)}</span>
         </span>
       </button>`;
  view.innerHTML = `
    ${back}
    ${pageHead(block ? block.title : topic.title, "Карточки", choice ? (multi ? "Отметьте все верные варианты и нажмите «Проверить». «Не знаю» вернёт вопрос через несколько карточек." : "Выберите вариант. «Не знаю» вернёт этот вопрос через несколько карточек.") : "«Знаю» скрывает карточку. «Не знаю» вернёт её через несколько карточек.")}
    <p class="progress-label">${esc(card.topic || topic.title)} · осталось ${visible.length}${again ? " · снова" : ""}${hiddenHere ? ` · скрыто ${hiddenHere}` : ""}</p>
    ${choiceBlock}
    <div class="row">
      <button class="btn" type="button" id="card-prev" ${study.trail.length ? "" : "disabled"}>Назад</button>
      <button class="btn btn-miss" type="button" id="card-miss">Не знаю</button>
      <button class="btn btn-know" type="button" id="card-know">Знаю</button>
    </div>
    ${hiddenHere ? `<div class="row"><button class="btn" type="button" id="cards-reset">Вернуть скрытые (${hiddenHere})</button></div>` : ""}`;
  const flashcard = document.getElementById("flashcard");
  if (flashcard) {
    flashcard.addEventListener("click", () => {
      study.flipped = !study.flipped;
      render();
    });
  }
  document.querySelectorAll(".quiz-options .option").forEach((button) => {
    button.addEventListener("click", () => {
      if (study.cardLocked) return;
      const optionIndex = Number(button.dataset.index);
      if (!multi) {
        study.cardPicked = [optionIndex];
        study.cardLocked = true;
        render();
        return;
      }
      study.cardPicked = picked.includes(optionIndex)
        ? picked.filter((value) => value !== optionIndex)
        : picked.concat(optionIndex);
      render();
    });
  });
  const check = document.getElementById("card-check");
  if (check) {
    check.addEventListener("click", () => {
      study.cardLocked = true;
      render();
    });
  }
  document.getElementById("card-prev").addEventListener("click", () => {
    const previous = study.trail.pop();
    if (!previous) return;
    known.delete(previous);
    saveKnown(study.scope, known);
    study.revealId = previous;
    study.flipped = false;
    clearCardAnswer();
    render();
  });
  document.getElementById("card-miss").addEventListener("click", () => {
    study.trail.push(card.id);
    buryCurrent();
    study.flipped = false;
    clearCardAnswer();
    render();
  });
  document.getElementById("card-know").addEventListener("click", () => {
    study.trail.push(card.id);
    known.add(card.id);
    saveKnown(study.scope, known);
    if (study.repeats instanceof Set) study.repeats.delete(card.id);
    study.order = (study.order || []).filter((id) => id !== card.id);
    if (study.card >= study.order.length) study.card = 0;
    study.flipped = false;
    clearCardAnswer();
    render();
  });
  const reset = document.getElementById("cards-reset");
  if (reset) {
    reset.addEventListener("click", () => {
      releaseDeck(known, deck);
      study.card = 0;
      study.trail = [];
      study.flipped = false;
      clearCardAnswer();
      render();
    });
  }
}

function answerList(item) {
  return Array.isArray(item.answer) ? item.answer : [item.answer];
}

function sameAnswers(picked, answers) {
  if (picked.length !== answers.length) return false;
  const chosen = new Set(picked);
  return answers.every((index) => chosen.has(index));
}

function drawTests(course, topic, materials, blockId) {
  if (materials.blocks.length && !materials.blocks.some((block) => block.id === blockId)) {
    drawBlockPicker(course, topic, materials, "tests");
    return;
  }
  const block = materials.blocks.find((item) => item.id === blockId) || null;
  if (block) openStudyBlock(block.id);
  const questions = block ? materials.questions.slice(block.from - 1, block.to) : materials.questions;
  const total = questions.length;
  const back = block ? `<a class="back" href="${topicHref(course.id, topic.id, "tests")}">Все блоки</a>` : "";
  if (!total) {
    view.innerHTML = `
      ${back}
      ${pageHead(topic.title, "Тест", "")}
      ${emptyState("Вопросов пока нет", "Добавьте их в questions.json этой темы.")}`;
    return;
  }
  if (study.quiz >= total) {
    view.innerHTML = `
      ${back}
      ${pageHead(block ? block.title : topic.title, "Тест пройден", "Это самопроверка по этому блоку.")}
      <section class="panel result">
        <p class="result-score">${study.correct} из ${total}</p>
        <button class="btn btn-primary" type="button" id="quiz-restart">Пройти ещё раз</button>
      </section>`;
    document.getElementById("quiz-restart").addEventListener("click", () => {
      study.quiz = 0;
      study.picked = [];
      study.locked = false;
      study.correct = 0;
      render();
    });
    return;
  }
  const item = questions[study.quiz];
  const answers = answerList(item);
  const multi = answers.length > 1;
  const picked = Array.isArray(study.picked) ? study.picked : [];
  const locked = study.locked;
  const right = locked && sameAnswers(picked, answers);
  const theory = item.theory || item.explain || "";
  view.innerHTML = `
    ${back}
    ${pageHead(block ? block.title : topic.title, "Тест", multi ? "Верных вариантов несколько. После ошибки откроется объяснение." : "Один верный вариант. После ошибки откроется объяснение.")}
    <p class="progress-label">Вопрос ${study.quiz + 1} из ${total} · верно ${study.correct}</p>
    <div class="quiz-progress"><span style="width: ${Math.round((study.quiz / total) * 100)}%"></span></div>
    <p class="quiz-prompt">${esc(item.q)}</p>
    <div class="quiz-options">
      ${(item.options || [])
        .map((option, index) => {
          let cls = "";
          if (locked && answers.includes(index)) cls = " is-right";
          else if (locked && picked.includes(index)) cls = " is-wrong";
          else if (!locked && picked.includes(index)) cls = " is-picked";
          return `<button type="button" class="option${cls}" data-index="${index}" ${locked ? "disabled" : ""}>${esc(option)}</button>`;
        })
        .join("")}
    </div>
    ${locked && !right && theory ? `<section class="theory"><p class="theory-kicker">Почему так</p><p>${esc(theory)}</p></section>` : ""}
    ${!locked && multi ? `<div class="row"><button class="btn btn-primary" type="button" id="quiz-check">Проверить</button></div>` : ""}
    ${locked ? `<div class="row"><button class="btn btn-primary" type="button" id="quiz-next">${study.quiz === total - 1 ? "К результату" : "Дальше"}</button></div>` : ""}`;
  document.querySelectorAll(".option").forEach((button) => {
    button.addEventListener("click", () => {
      if (study.locked) return;
      const index = Number(button.dataset.index);
      if (!multi) {
        study.picked = [index];
        study.locked = true;
        if (sameAnswers(study.picked, answers)) study.correct += 1;
        render();
        return;
      }
      const next = picked.includes(index) ? picked.filter((value) => value !== index) : picked.concat(index);
      study.picked = next;
      render();
    });
  });
  const check = document.getElementById("quiz-check");
  if (check) {
    check.addEventListener("click", () => {
      study.locked = true;
      if (sameAnswers(picked, answers)) study.correct += 1;
      render();
    });
  }
  const next = document.getElementById("quiz-next");
  if (next) {
    next.addEventListener("click", () => {
      study.quiz += 1;
      study.picked = [];
      study.locked = false;
      render();
    });
  }
}

function ticketBody(ticket) {
  if (Array.isArray(ticket.blocks) && ticket.blocks.length) {
    return `<div class="ticket-body">${renderBlocks(ticket.blocks)}</div>`;
  }
  return `<p class="ticket-answer">${esc(ticket.answer || "")}</p>`;
}

function drawTickets(topic, materials) {
  if (!materials.tickets.length) {
    view.innerHTML = `
      ${pageHead(topic.title, "Билеты", "")}
      ${emptyState("Билетов пока нет", "Добавьте их в tickets.json этой темы.")}`;
    return;
  }
  view.innerHTML = `
    ${pageHead(topic.title, "Билеты", "Сначала ответьте сами, потом откройте схему и опору.")}
    <ol class="tickets">
      ${materials.tickets
        .map((ticket, index) => {
          const open = study.ticket === index;
          return `
            <li class="ticket">
              <button class="ticket-toggle" type="button" data-index="${index}" aria-expanded="${open}">
                <span class="ticket-num">${String(index + 1).padStart(2, "0")}</span>
                <span>
                  <span class="ticket-title">${esc(ticket.title)}</span>
                  <span class="ticket-meta">${esc(ticket.prompt)}</span>
                </span>
              </button>
              ${open ? ticketBody(ticket) : ""}
            </li>`;
        })
        .join("")}
    </ol>`;
  document.querySelectorAll(".ticket-toggle").forEach((button) => {
    button.addEventListener("click", () => {
      const index = Number(button.dataset.index);
      study.ticket = study.ticket === index ? null : index;
      render();
    });
  });
}

function showError(error) {
  view.innerHTML = emptyState("Не удалось открыть материалы", error.message || "Проверьте файлы темы.");
}

async function render() {
  const token = ++renderToken;
  const route = parseRoute();
  const hash = location.hash;
  try {
    if (route.name === "home") {
      const catalog = await Library.catalog();
      if (token !== renderToken) return;
      drawNav(route, null, null);
      drawHome(catalog || { courses: [] });
    } else if (route.name === "course") {
      const course = await Library.course(route.courseId);
      if (token !== renderToken) return;
      if (!course) {
        drawNav(route, null, null);
        showError(new Error("Такого курса нет в каталоге."));
      } else {
        drawNav(route, course, null);
        drawCourse(course);
      }
    } else {
      const course = await Library.course(route.courseId);
      if (token !== renderToken) return;
      const topic = course && (course.topics || []).find((item) => item.id === route.topicId);
      if (!course || !topic) {
        drawNav(route, course, null);
        showError(new Error("Такой темы нет в курсе."));
        return;
      }
      rememberScope(route);
      const materials = await Library.materials(route.courseId, route.topicId);
      if (token !== renderToken) return;
      drawNav(route, course, topic);
      if (route.section === "knowledge") drawKnowledge(course, topic, materials, route.noteId);
      else if (route.section === "cards") drawCards(course, topic, materials, route.noteId);
      else if (route.section === "tests") drawTests(course, topic, materials, route.noteId);
      else if (route.section === "tickets") drawTickets(topic, materials);
      else drawHub(course, topic, materials);
    }
  } catch (error) {
    if (token !== renderToken) return;
    showError(error);
  }
  if (hash !== render.lastHash) {
    window.scrollTo(0, 0);
    render.lastHash = hash;
  }
}

window.addEventListener("hashchange", render);
render();
