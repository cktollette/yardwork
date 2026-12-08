import { MIN_BOUNDARY_VERTICES } from '../mow/repositories';
import { formatThousands } from '../mow/format';

/**
 * The lawn drawing screen's chrome as data (docs/design/redesign.md, Lawn
 * drawing): what the status pill says and how the three bottom bar slots look,
 * for every state. Pure, so each row of the spec's state table is a test.
 * Copy is ASCII-only: the two status parts are separate strings, laid out with
 * space between them, never joined by a character.
 */

/** Plain: no fill, ink. On: primaryTint, primary. Primary: primary, white. */
export type SlotStyle = 'plain' | 'on' | 'primary';

export type SlotAction = 'toggleDraw' | 'undo' | 'done' | 'toggleEdit' | 'redraw' | 'save';

export interface ChromeSlot {
  action: SlotAction;
  label: string;
  style: SlotStyle;
  disabled: boolean;
  /** A toggle is a switch for VoiceOver; `checked` is its state. */
  toggle: boolean;
  checked: boolean;
}

export interface DrawChrome {
  /** The bold first part of the status pill. */
  statusLead: string;
  /** The regular second part, or null when the state has only one. */
  statusDetail: string | null;
  slots: [ChromeSlot, ChromeSlot, ChromeSlot];
  /** Saving: all three slots disabled and the bar at 60 percent. */
  dimmed: boolean;
}

export interface DrawState {
  vertexCount: number;
  closed: boolean;
  /** Draw while the ring is open; Edit points once it is closed. */
  editing: boolean;
  saving: boolean;
  areaSqFt: number;
}

export const pointsLabel = (n: number) => `${n} ${n === 1 ? 'point' : 'points'}`;

const slot = (
  action: SlotAction,
  label: string,
  style: SlotStyle,
  disabled = false,
  toggle = false,
  checked = false,
): ChromeSlot => ({ action, label, style, disabled, toggle, checked });

export function drawChrome(state: DrawState): DrawChrome {
  const { vertexCount, closed, editing, saving } = state;

  if (closed) {
    return {
      statusLead: `${formatThousands(state.areaSqFt)} sq ft`,
      statusDetail: editing ? 'Drag a point' : pointsLabel(vertexCount),
      slots: [
        slot('toggleEdit', 'Edit points', editing ? 'on' : 'plain', saving, true, editing),
        slot('redraw', 'Redraw', 'plain', saving),
        slot('save', saving ? 'Saving...' : 'Save lawn', 'primary', saving),
      ],
      dimmed: saving,
    };
  }

  const canClose = vertexCount >= MIN_BOUNDARY_VERTICES;
  const drawSlot = slot('toggleDraw', 'Draw', editing ? 'on' : 'plain', false, true, editing);
  const undoSlot = slot('undo', 'Undo', 'plain', vertexCount === 0);
  const doneSlot = slot('done', 'Done', canClose ? 'primary' : 'plain', !canClose);

  if (vertexCount === 0) {
    return {
      statusLead: editing ? 'Tap to place points' : 'Pan to frame your lawn',
      statusDetail: null,
      slots: [drawSlot, undoSlot, doneSlot],
      dimmed: false,
    };
  }
  return {
    statusLead: pointsLabel(vertexCount),
    statusDetail: editing ? 'Tap to place' : 'Pan to frame',
    slots: [drawSlot, undoSlot, doneSlot],
    dimmed: false,
  };
}
