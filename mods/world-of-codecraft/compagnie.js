// The company (a popup from the header's heroes plaque): every agent as its hero, grouped by what
// it needs, most urgent first (help needed, quest to turn in, on a quest, resting), drawn like the
// board. A line: the hero's portrait, name and program; its district and quest; its folder and
// branch; and, from the activity hook (activite.js's state files), what it is doing right now and
// for how long. Click a line: the agent gets the focus, exactly as when its hero is picked anywhere
// else, and the popup closes. Shell terminals (the guards) are not heroes and are left out.

import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { agents, panes, home, readTextFile, run, props, setShared, closeOverlay } from "herdr";
import { heroOf, heroTitle, QUEST, folder } from "./kit.js";
import { PANEL } from "./prs.js";
import { t } from "./i18n.js";
import { P, txt, title, gem, mark, portrait, bar, frame, frameT } from "./ui.js";
import { gradient } from "./kit.js";

export const W = 600, H = 560; // the popup's size (a popup's content needs a definite height)

const ORDER = ["blocked", "done", "working", "idle"];
const TONE = { blocked: P.blocked, done: P.done, working: P.working, idle: P.idle };
const POLL = 2000; // the activity files, while the popup is open

/** How long since `ms`: "<1 min", "12 min", "3h 05", "2d". */
function since(ms) {
  const m = Math.floor((Date.now() - ms) / 60_000);
  if (m < 1) return t("lessThanMin");
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return h < 48 ? `${h}h ${String(m % 60).padStart(2, "0")}` : `${Math.floor(h / 24)}${t("days")}`;
}

export default class Compagnie {
  init(_p, cx) {
    this.act = {}; // address → the activity hook's state
    const read = (cx) => cx.spawn(async (cx) => {
      const dir = `${home()}/.local/state/world-of-codecraft`;
      const next = {};
      for (const a of agents()) {
        try { next[a.address] = JSON.parse((await readTextFile(`${dir}/${a.address}.json`)) ?? "null"); } catch {}
      }
      this.act = next;
      cx.notify();
    });
    read(cx);
    cx.timer.every(POLL, read);
    setShared(PANEL, { list: "heroes", overlay: props()?.overlay });
  }

  async close() {
    setShared(PANEL, { list: "heroes", closedAt: Date.now() });
  }

  focus(a) {
    run("agent.focus", { terminal: a.address });
    const o = props()?.overlay;
    if (o) closeOverlay(o);
  }

  /** What the hook says the agent is doing, and since when; only while it works. */
  doing(a) {
    const s = this.act[a.address];
    if (a.status !== "working" || !s?.act || s.act === "fini") return null; // "turn over" but herdr says working: say nothing
    const bits = [t("doing")[s.act] ?? s.act];
    if (s.depuis) bits.push(since(s.depuis));
    if (s.subs) bits.push(t("subagents", s.subs));
    if (s.errTache) bits.push(t("failedTools", s.errTache));
    return bits.join(" · ");
  }

  line(a, where) {
    const h = heroOf(a.address, a.program);
    const st = a.status;
    const doing = this.doing(a);
    const place = [`${a.space_name ?? ""} › ${a.tab_name ?? ""}`, where?.cwd ? folder(where.cwd) : null, where?.branch ? `⎇ ${where.branch}` : null]
      .filter(Boolean).join(" · ");
    return h_flex().id(`heros-${a.address}`).relative().h(54).pl(5).pr(8).gap(8).items_center().rounded(2).cursor_pointer()
      .bg(st === "blocked" ? "#3a1216" : a.focused ? "#ffffff0c" : "#00000000").hover((s) => s.bg("#ffffff10"))
      .tooltip(`${heroTitle(h)} · ${a.program?.name ?? ""}\n${t("focusTip")}`)
      .on_click(() => this.focus(a))
      .child(div().w(16).flex_none().flex().justify_center().child(mark(st) ?? gem(st, true)))
      .child(div().flex_none().child(portrait(h, 26)))
      .child(v_flex().flex_1().min_w(0).gap(0)
        .child(h_flex().min_w(0).gap(6)
          .child(txt(h.name, 15, a.focused ? P.goldHi : P.cream, 800).flex_none())
          .child(txt(`${t("cls")[h.cls] ?? h.cls} · ${a.program?.name ?? ""}`, 13, P.muted, 700).min_w(0).truncate()))
        .child(txt(place, 13, P.dim, 700).truncate())
        .when(Boolean(doing), (e) => e.child(txt(doing, 13, TONE[st], 700).truncate())));
  }

  /** One state, as one of the board's district cards. */
  group(st, list, where) {
    return div().id(`etat-${st}`).relative().flex_none().mx(2).mt(6).bg(P.enamel)
      .child(v_flex().relative().gap(2).p(6)
        .child(h_flex().h(28).pl(6).pr(4).gap(6).items_center()
          .child(mark(st) ?? gem(st, true))
          .child(txt(QUEST[st]?.mot ?? st, 16, TONE[st], 800).flex_1())
          .child(txt(String(list.length), 16, P.goldHi, 800).mr(4)))
        .child(v_flex().gap(1).children(list.map((a) => this.line(a, where[a.address])))))
      .children(frame(st === "blocked" ? "fin-rubis" : "fin"));
  }

  render() {
    const all = agents();
    const where = Object.fromEntries(panes().filter((p) => p.terminal).map((p) => [p.terminal, p]));
    const groups = ORDER.map((st) => [st, all.filter((a) => a.status === st)]).filter(([, l]) => l.length);
    const busy = all.filter((a) => a.status === "working").length;
    const T = frameT("cadre");
    return div().id("compagnie").w(W).h(H).relative().bg(P.leather)
      .child(gradient("#2b1e16", "#100b0a", 165))
      .child(v_flex().absolute().left(T).right(T).top(T).bottom(T)
        .child(div().relative().flex_none().h(30).children(bar("bandeau"))
          .child(h_flex().absolute().left(24).right(24).top(0).bottom(0).gap(8).items_center()
            .child(title(t("heroesTitle"), 17, P.goldHi).flex_1())
            .child(txt(t("heroesCount", busy, all.length), 14, P.muted, 700))))
        .child(v_flex().id("compagnie-liste").flex_1().min_h(0).overflow_y_scrollbar().px(2).pb(10)
          .children(groups.length ? groups.map(([st, l]) => this.group(st, l, where))
            : [txt(t("noHeroes"), 15, P.dim, 700).px(12).py(16)])))
      .children(frame("cadre"));
  }
}
