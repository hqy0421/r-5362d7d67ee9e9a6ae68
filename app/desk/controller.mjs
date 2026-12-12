import { intakePanel } from '../ui/intake.mjs';
import { adjustLayout, changeBoard, createDesk, displayView, selectProfile, startRun } from '../plan/session.mjs';
import { parseDeskRoute } from '../plan/routes.mjs';
import { rowInLayout } from '../plan/layout.mjs';
import { ProfileBridge } from './request-bridge.mjs';
import { handoffPanel } from '../handoff/view.mjs';
import { compileDelivery } from '../handoff/model.mjs';
import { saveHandoff, saveReceipt } from '../handoff/export.mjs';
import { SampleLedger } from '../metrics/ledger.mjs';
import { metricsPanel } from '../metrics/view.mjs';
import { timelinePanel } from '../metrics/timeline.mjs';
import { NoteRegister } from '../notes/register.mjs';
import { notePanel } from '../notes/view.mjs';
import { FramePool } from '../preview/frames.mjs';
import { PreviewStage, proofIndex } from '../preview/stage.mjs';
import { replacePreservingFocus, runPanel, selectNavigation } from '../ui/panels.mjs';

export class DeskController {
  #desk;
  #route;
  #pool;
  #stage;
  #register;
  #ledger;
  #bridge;
  #receipts = [];
  #reopenedId = null;
  #updateScheduled = false;

  constructor() {
    this.#route = parseDeskRoute(location);
    this.#desk = createDesk(this.#route);
    this.#register = new NoteRegister(localStorage);
    this.#ledger = new SampleLedger(performance.timeOrigin);
    this.#pool = new FramePool(location.origin, (record, event) => this.#event(record, event));
    this.#bridge = new ProfileBridge(location.origin);
    this.#stage = new PreviewStage(document.getElementById('proof-stage'), this.#pool, {
      remove: id => this.#remove(id),
      revise: id => this.#revise(id),
      reading: id => this.#reading(id),
      earlier: id => this.#move(id, -1),
      later: id => this.#move(id, 1),
      jump: (id, section) => this.#jump(id, section)
    });
  }

  open() {
    for (const button of document.querySelectorAll('.main-nav button')) {
      button.addEventListener('click', () => this.#navigate(button.dataset.view));
    }
    this.#stage.reset(this.#desk.layout, null);
    this.#refreshSetup();
    this.#navigate('deck');
    if (this.#route.autoStart) {
      this.#start();
      if (this.#route.focus !== this.#desk.layout.board.lead) this.#stage.focus(this.#route.focus);
    } else {
      this.#tell('选择校样台并开始校阅');
    }
  }

  #board(id) {
    this.#pool.clear();
    this.#desk = changeBoard(this.#desk, id);
    this.#receipts = [];
    this.#reopenedId = null;
    this.#bridge.reset();
    this.#stage.reset(this.#desk.layout, null);
    this.#refreshSetup();
    this.#refreshCurrent();
    this.#tell('已切换到' + this.#desk.layout.board.label);
  }

  #profile(id) {
    this.#desk = selectProfile(this.#desk, id);
    this.#refreshSetup();
    this.#tell('网络情境将在下一轮应用');
  }

  #start() {
    this.#desk = startRun(this.#desk);
    this.#ledger.begin(this.#desk.currentRun);
    this.#bridge.reset();
    this.#stage.reset(this.#desk.layout, this.#desk.currentRun);
    this.#refreshSetup();
    this.#refreshCurrent();
    this.#tell('当前运行 ' + this.#desk.currentRun.id);
  }

  #move(id, direction) {
    this.#desk = adjustLayout(this.#desk, id, 'move', direction);
    this.#stage.reset(this.#desk.layout, this.#desk.currentRun);
    this.#refreshCurrent();
    this.#tell('已重新排入校样 ' + rowInLayout(this.#desk.layout, id).folio);
  }

  #remove(id) {
    const layout = this.#desk.layout;
    this.#desk = adjustLayout(this.#desk, id, 'remove');
    if (layout === this.#desk.layout) return;
    this.#stage.trim(this.#desk.layout, id);
    this.#refreshCurrent();
    this.#tell('已从校样台撤下该页');
  }

  #revise(id) {
    this.#desk = adjustLayout(this.#desk, id, 'revise');
    this.#stage.replacePage(this.#desk.layout, id, this.#desk.currentRun);
    this.#refreshCurrent();
    this.#tell('已切换版次');
  }

  #reading(id) {
    this.#desk = adjustLayout(this.#desk, id, 'reading');
    this.#stage.replacePage(this.#desk.layout, id, this.#desk.currentRun);
    this.#refreshCurrent();
    this.#tell(rowInLayout(this.#desk.layout, id).reading === 'light' ? '已调整为轻读' : '已调整为常规阅读');
  }

  #focus(id, scroll = true) {
    this.#desk = adjustLayout(this.#desk, id, 'focus');
    this.#refreshCurrent();
    if (scroll) this.#stage.focus(id);
  }

  #jump(id, section) {
    this.#focus(id, false);
    const position = this.#pool.jump(id, section);
    this.#tell(position ? '已定位 · ' + position.title : '段落还未准备好');
  }

  #companion() {
    const layout = this.#desk.layout;
    return layout.compare ? layout.rows.find(row => row.id !== layout.focus)?.id : null;
  }

  #align() {
    const target = this.#companion();
    if (!target) return;
    const alignment = this.#pool.align(this.#desk.layout.focus, target);
    const section = alignment.target?.title;
    this.#tell(section ? '另一页已滚动 · ' + section : '另一页还未准备好');
  }

  #saveNote(text) {
    const layout = this.#desk.layout;
    const note = this.#register.add(layout.board.id, {
      source: layout.focus,
      sourcePosition: this.#pool.position(layout.focus),
      other: this.#companion(),
      text
    });
    if (note) {
      this.#refreshCurrent();
      this.#tell('已记下校阅笔记');
    }
  }

  #openNote(note) {
    this.#focus(note.source);
    this.#pool.jump(note.source, note.sourceSection);
    if (note.target) this.#pool.jump(note.target, note.targetSection);
    this.#tell('已打开笔记位置');
  }

  #removeNote(id) {
    this.#register.remove(this.#desk.layout.board.id, id);
    this.#refreshCurrent();
  }

  #navigate(view) {
    this.#desk = displayView(this.#desk, view);
    selectNavigation(view);
    this.#refreshCurrent();
  }

  #event(record, event) {
    this.#ledger.record(record, event);
    if (this.#desk.currentRun?.id !== record.run.id) return;
    if (event.type === 'mount') this.#stage.showPhase(record.row.id, '在打开', 'neutral');
    if (event.type === 'load') this.#stage.showPhase(record.row.id, '可读', 'ready');
    if (this.#desk.view !== 'deck' && !this.#updateScheduled) {
      this.#updateScheduled = true;
      requestAnimationFrame(() => {
        this.#updateScheduled = false;
        this.#refreshCurrent();
      });
    }
  }

  async #readWire() {
    const run = this.#desk.currentRun;
    if (!run) return;
    try {
      await this.#bridge.read(run.id);
      this.#refreshCurrent();
      this.#tell('已取到本地服务请求账');
    } catch (error) {
      this.#tell(error.message);
    }
  }

  #refreshSetup() {
    const setup = document.getElementById('run-panel');
    replacePreservingFocus(setup, runPanel(this.#desk, {
      board: id => this.#board(id),
      profile: id => this.#profile(id),
      start: () => this.#start()
    }));
  }

  #refreshCurrent() {
    const view = this.#desk.view;
    const layout = this.#desk.layout;
    const notes = this.#register.read(layout.board.id);
    if (view === 'deck') {
      const plan = document.getElementById('intake-plan');
      const visible = plan.querySelector('details')?.open ?? false;
      plan.replaceChildren(intakePanel(layout, visible));
      replacePreservingFocus(document.getElementById('proof-index'),
        proofIndex(layout, layout.board.pages, id => this.#focus(id)));
      const form = document.getElementById('note-message');
      const draft = form?.value;
      replacePreservingFocus(document.getElementById('notes'), notePanel(layout, notes, {
        align: () => this.#align(),
        save: text => this.#saveNote(text),
        open: note => this.#openNote(note),
        remove: id => this.#removeNote(id)
      }));
      const next = document.getElementById('note-message');
      if (draft && next) next.value = draft;
    } else if (view === 'samples') {
      const wire = this.#bridge.current(this.#desk.currentRun?.id);
      const child = metricsPanel(this.#desk, this.#ledger, wire, {
        inspect: id => {
          this.#navigate('deck');
          this.#focus(id);
        },
        wire: () => this.#readWire()
      });
      const entries = this.#ledger.entries(this.#desk.currentRun?.id);
      const timeline = timelinePanel(entries);
      replacePreservingFocus(document.getElementById('samples'), timeline ? [...child, timeline] : child);
    } else if (view === 'handoff') {
      const model = compileDelivery(this.#desk, this.#pool, this.#ledger, notes, location.origin);
      replacePreservingFocus(document.getElementById('handoff'), handoffPanel(model, {
        receipts: this.#receipts,
        reopenedId: this.#reopenedId
      }, {
        tell: message => this.#tell(message),
        confirmText: receipt => {
          this.#receipts.push(receipt);
          this.#reopenedId = receipt.id;
          this.#refreshCurrent();
          this.#tell('文字交付凭据已留存，可随时重开或另存');
        },
        confirmComplete: receipt => {
          this.#receipts.push(receipt);
          this.#reopenedId = receipt.id;
          this.#refreshCurrent();
          this.#tell('同页同版图版已到齐，完整入册凭据已生成');
        },
        reopen: id => {
          this.#reopenedId = id;
          this.#refreshCurrent();
          this.#tell('已重开凭据，只显示当时交出的内容');
        },
        saveReceipt: id => {
          const receipt = this.#receipts.find(item => item.id === id);
          if (receipt) {
            saveReceipt(receipt);
            this.#tell('文字交付凭据已另存为 HTML');
          }
        },
        export: choice => saveHandoff(choice)
      }));
    }
  }

  #tell(message) {
    document.getElementById('desk-status').textContent = message;
  }
}
