/**
 * Amazon chess browser module. Movement and arrow hints are forced on for the
 * current player; the server sends only that player's legal points.
 */

const COLUMNS = 'ABCDEFGHJK';

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

function colorName(color) {
  return color === 'black' ? '黑棋' : '白棋';
}

function playerName(view, userId) {
  return view.players.find((player) => player.userId === userId)?.name || userId;
}

function coordinate(size, index) {
  return `${COLUMNS[index % size]}${Math.floor(index / size) + 1}`;
}

function phaseText(view, myColor) {
  if (view.status === 'finished') return '对局结束';
  if (view.status === 'waiting') return '等待双方准备';
  if (view.phase === 'move') {
    if (view.selected !== null) return '选择移动位置';
    return view.turn === myColor ? '请选择一枚棋子' : '等待对手移动';
  }
  if (view.phase === 'arrow') {
    return view.turn === myColor ? '请选择射箭位置' : '等待对手射箭';
  }
  return '';
}

export function render(container, { view, myUserId, onAction }) {
  container.replaceChildren();
  const root = el('div', 'amazons-shell');
  if (!view || view.schema !== 'amazons-v1') {
    root.appendChild(el('p', 'muted', '等待亚马逊棋视图…'));
    container.appendChild(root);
    return;
  }

  const spectator = !view.you;
  const myColor = view.you?.color || null;
  const myTurn = view.status === 'playing' && view.turn === myColor;
  const moveTargets = new Set(view.moveTargets || []);
  const shotTargets = new Set(view.shotTargets || []);
  const selected = view.selected;

  const header = el('div', 'amazons-header');
  header.appendChild(el('span', 'amazons-mode', '10×10 · 移动 + 射箭'));
  header.appendChild(el('span', 'amazons-you', myColor ? `你执${colorName(myColor)}` : '观战中'));
  header.appendChild(
    el(
      'span',
      'amazons-turn',
      view.status === 'playing' && view.turn ? `${colorName(view.turn)}回合` : '',
    ),
  );
  root.appendChild(header);
  root.appendChild(el('p', 'amazons-phase', phaseText(view, myColor)));

  const tools = el('div', 'amazons-tools');
  if (!spectator && view.status === 'playing') {
    const resign = el('button', 'amazons-button danger', '认输');
    resign.type = 'button';
    resign.addEventListener('click', () => {
      if (window.confirm('确定认输吗？')) onAction({ type: 'resign' });
    });
    tools.appendChild(resign);
  }
  root.appendChild(tools);

  const board = el('div', 'amazons-board');
  board.setAttribute('role', 'grid');
  for (let index = 0; index < view.size * view.size; index += 1) {
    const value = view.board?.[index] ?? null;
    const cell = el(
      'button',
      `amazons-cell${(Math.floor(index / view.size) + (index % view.size)) % 2 ? ' dark' : ''}${value ? ` has-${value}` : ''}${selected === index ? ' selected' : ''}${moveTargets.has(index) ? ' move-target' : ''}${shotTargets.has(index) ? ' shot-target' : ''}${view.lastMove?.to === index || view.lastMove?.arrow === index ? ' last' : ''}`,
    );
    cell.type = 'button';
    cell.setAttribute('role', 'gridcell');
    cell.title = coordinate(view.size, index);
    if (value === 'black' || value === 'white') {
      cell.appendChild(el('span', `amazons-piece ${value}`, '♛'));
    } else if (value === 'arrow') {
      cell.appendChild(el('span', 'amazons-arrow', '✕'));
    }
    if (myTurn && view.status === 'playing') {
      const canSelect = view.phase === 'move' && value === myColor;
      const canMove = view.phase === 'move' && moveTargets.has(index);
      const canShoot = view.phase === 'arrow' && shotTargets.has(index);
      if (canSelect || canMove || canShoot) {
        cell.classList.add('clickable');
        cell.addEventListener('click', () => {
          if (canSelect) onAction({ type: 'select', index });
          else if (canMove) onAction({ type: 'move', to: index });
          else if (canShoot) onAction({ type: 'shoot', index });
        });
      }
    }
    cell.disabled = !cell.classList.contains('clickable');
    board.appendChild(cell);
  }
  root.appendChild(board);

  const legend = el('div', 'amazons-legend');
  for (const player of view.players) {
    legend.appendChild(
      el('span', `amazons-player ${player.color}`, `${player.name} · ${colorName(player.color)}`),
    );
  }
  root.appendChild(legend);

  if (view.result) {
    const result = el('div', 'amazons-result');
    const winner = view.result.winners.length
      ? `${view.result.winners.map((id) => playerName(view, id)).join('、')} 获胜`
      : '对局结束';
    result.appendChild(el('strong', '', winner));
    result.appendChild(el('span', 'muted', view.result.reason === 'resign' ? '认输' : '对手无子可动'));
    root.appendChild(result);
  }

  container.appendChild(root);
}
