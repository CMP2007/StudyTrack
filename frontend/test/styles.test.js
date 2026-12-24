import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const testDir = dirname(fileURLToPath(import.meta.url));
const srcDir = join(dirname(testDir), 'src');
const stylesDir = join(srcDir, 'styles');
const indexPath = join(stylesDir, 'index.css');
const mainPath = join(srcDir, 'main.jsx');
const MAX_LINES_PER_FILE = 200;

// Se leen todas las hojas para que las guardas de tokens y controles cubran el
// conjunto y no un único archivo. La división por responsabilidad se comprueba
// con las aserciones estructurales de más abajo.
const cssFiles = readdirSync(srcDir, { recursive: true })
  .filter((file) => file.endsWith('.css'))
  .map((file) => join(srcDir, file));

const styles = cssFiles.map((file) => readFileSync(file, 'utf8')).join('\n');

const ROOT_BLOCK = /:root\s*\{([\s\S]*?)\}/;
const rootMatch = styles.match(ROOT_BLOCK);
const outsideRoot = styles.replace(ROOT_BLOCK, '');

const IMPORT = /@import\s+['"]([^'"]+)['"]\s*;/g;

function importedFiles(source) {
  return [...source.matchAll(IMPORT)].map((match) => match[1].replace(/^\.\//, ''));
}

// Literales de color que deben vivir solo en los tokens de :root. Se excluyen
// las palabras que solo contienen "white"/"black" (white-space) y los valores
// transparent/currentColor, que no forman parte de la paleta.
const COLOR_LITERAL =
  /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(|\bwhite\b(?![\w-])|\bblack\b(?![\w-])/g;

function collect(pattern, text) {
  return [...text.matchAll(pattern)].map((match) => match[1]);
}

// Selectores de cada regla, sin las preludios de las at-rules (@media…).
function ruleSelectors(css) {
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '');

  return [...withoutComments.matchAll(/([^{}]+)\{/g)]
    .map((match) => match[1].trim())
    .filter((prelude) => !prelude.startsWith('@'))
    .flatMap((prelude) => prelude.split(',').map((selector) => selector.trim()));
}

// Un control estilizado por elemento empieza por input/select/textarea; los
// selectores acotados (p. ej. `.duration__item input`) no cuentan como fuga.
const CONTROL_ELEMENT = /^(input|select|textarea)(?![\w-])/;

// Devuelve la etiqueta de apertura completa de cada control. Se avanza con
// control de llaves y comillas porque los atributos pueden contener `>` (por
// ejemplo, en una función flecha) o texto con etiquetas.
const CONTROL_START = /<(input|select|textarea)\b/g;

function controlTags(source) {
  const tags = [];

  for (const match of source.matchAll(CONTROL_START)) {
    let depth = 0;
    let quote = null;

    for (let index = match.index; index < source.length; index += 1) {
      const char = source[index];

      if (quote) {
        if (char === quote) quote = null;
      } else if (char === '"' || char === "'" || char === '`') {
        quote = char;
      } else if (char === '{') {
        depth += 1;
      } else if (char === '}') {
        depth -= 1;
      } else if (char === '>' && depth === 0) {
        tags.push(source.slice(match.index, index + 1));
        break;
      }
    }
  }

  return tags;
}

describe('hojas de estilo', () => {
  it('declara los tokens en un único bloque :root', () => {
    expect(rootMatch).not.toBeNull();
    expect([...styles.matchAll(/:root\s*\{/g)]).toHaveLength(1);
  });

  it('no usa literales de color fuera de :root', () => {
    expect(outsideRoot.match(COLOR_LITERAL) ?? []).toEqual([]);
  });

  it('define todos los tokens que usa', () => {
    const defined = new Set(collect(/(--[\w-]+)\s*:/g, styles));
    const used = collect(/var\((--[\w-]+)\)/g, styles);

    expect(used.filter((token) => !defined.has(token))).toEqual([]);
  });

  it('no estiliza controles de formulario por selector de elemento', () => {
    const globalControls = ruleSelectors(styles).filter((selector) => CONTROL_ELEMENT.test(selector));

    expect(globalControls).toEqual([]);
  });

  it('aplica la clase control a todos los controles de formulario', () => {
    const missing = readdirSync(srcDir, { recursive: true })
      .filter((file) => file.endsWith('.jsx'))
      .flatMap((file) => {
        const path = join(srcDir, file);
        const source = readFileSync(path, 'utf8');

        return controlTags(source)
          .filter((tag) => !/\bcontrol\b/.test(tag))
          .map((tag) => `${relative(srcDir, path)}: ${tag.split('\n')[0]}`);
      });

    expect(missing).toEqual([]);
  });

  it('carga las hojas desde un manifiesto que solo contiene @import', () => {
    expect(existsSync(indexPath)).toBe(true);

    const indexSource = readFileSync(indexPath, 'utf8');
    const withoutComments = indexSource.replace(/\/\*[\s\S]*?\*\//g, '');

    expect(withoutComments.replace(IMPORT, '').trim()).toBe('');
  });

  it('importa cada hoja una sola vez y no deja hojas huérfanas', () => {
    const imports = importedFiles(readFileSync(indexPath, 'utf8'));
    const partials = cssFiles
      .filter((file) => file !== indexPath)
      .map((file) => relative(stylesDir, file))
      .sort();

    expect(new Set(imports).size).toBe(imports.length);
    expect([...imports].sort()).toEqual(partials);
  });

  it('reparte los estilos en hojas por responsabilidad', () => {
    expect(cssFiles.length).toBeGreaterThan(1);

    const oversized = cssFiles
      .map((file) => ({
        file: relative(srcDir, file),
        lines: readFileSync(file, 'utf8').split('\n').length,
      }))
      .filter(({ lines }) => lines > MAX_LINES_PER_FILE);

    expect(oversized).toEqual([]);
  });

  it('importa el manifiesto desde main.jsx', () => {
    expect(readFileSync(mainPath, 'utf8')).toContain("import './styles/index.css';");
  });
});

// Valores de layout de RF-5. El ancho del desvanecido de la nota se define aquí
// y se usa al estilar la nota (T8).
const LAYOUT_TOKENS = [
  '--z-modal',
  '--modal-width',
  '--modal-width-sm',
  '--modal-gap',
  '--heatmap-controls-width',
  '--heatmap-grid-min-width',
  '--button-min-height',
  '--textarea-min-height',
  '--field-grow-min-width',
  '--duration-input-width',
  '--icon-button-size',
  '--app-max-width',
  '--app-gutter',
  '--progress-height',
  '--subject-track-height',
  '--heatmap-cell-size',
];

const NOTE_FADE_TOKEN = '--note-fade-width';

function cssSource(file) {
  return readFileSync(join(stylesDir, file), 'utf8');
}

describe('tokens de layout (RF-5 y RF-6)', () => {
  it('define en :root los 16 valores de layout y el ancho del desvanecido', () => {
    for (const token of [...LAYOUT_TOKENS, NOTE_FADE_TOKEN]) {
      expect(rootMatch[1], `falta ${token}`).toContain(`${token}:`);
    }
  });

  it('usa cada token de layout al menos una vez', () => {
    const used = collect(/var\((--[\w-]+)\)/g, styles);
    const unused = LAYOUT_TOKENS.filter((token) => !used.includes(token));

    expect(unused).toEqual([]);
  });

  it('no conserva los literales sustituidos por tokens', () => {
    const literals = {
      'base.css': ['1040px', 'margin: 32px auto'],
      'buttons.css': ['min-height: 42px'],
      'forms.css': ['min-width: 180px', 'min-height: 56px'],
      'modal.css': ['z-index: 50', 'max-width: 520px', 'max-width: 400px', 'padding: 16px', 'calc(100vh - 32px)'],
      'sessions.css': ['width: 80px'],
      'heatmap.css': ['width: 240px', 'min-width: 260px', 'width: 14px', 'height: 14px'],
      'cards.css': ['height: 10px'],
      'stats.css': ['height: 8px'],
      'themes.css': ['width: 38px', 'min-width: 38px'],
    };

    for (const [file, values] of Object.entries(literals)) {
      const source = cssSource(file);
      for (const value of values) {
        expect(source, `${file} conserva ${value}`).not.toContain(value);
      }
    }
  });
});

describe('foco visible (RF-1 a RF-4)', () => {
  it('muestra el anillo de teclado en botones y enlaces', () => {
    expect(styles).toContain('button:focus-visible');
    expect(styles).toContain('a:focus-visible');
  });

  it('usa :focus-visible en los controles y no :focus', () => {
    const forms = cssSource('forms.css');

    expect(forms).toContain('.control:focus-visible');
    expect(forms).not.toContain('.control:focus {');
  });

  it('cubre el foco interno de los campos de fecha con :focus-within', () => {
    const forms = cssSource('forms.css');

    expect(forms).toContain('.control:focus-within');
  });

  it('respeta la preferencia de reducir movimiento', () => {
    expect(styles).toContain('prefers-reduced-motion: reduce');
  });
});

function ruleBody(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));

  return match ? match[1] : '';
}

describe('duración a 375 px (RF-7 y RF-8)', () => {
  it('permite encoger el bloque y cada elemento de la fila', () => {
    const forms = cssSource('forms.css');
    const selectors = ['.duration', '.duration__inputs', '.duration__item', '.duration__item input'];

    for (const selector of selectors) {
      expect(ruleBody(forms, selector), `${selector} sin min-width`).toContain('min-width: 0');
    }
  });

  it('limita el campo al ancho disponible y conserva la fila', () => {
    const forms = cssSource('forms.css');
    const input = ruleBody(forms, '.duration__item input');

    expect(input).toContain('width: var(--duration-input-width)');
    expect(input).toContain('max-width: 100%');
    expect(ruleBody(forms, '.duration__inputs')).not.toContain('flex-direction: column');
  });
});

describe('notas y alineación de la fila (RF-9, RF-16, RF-19 y RF-20)', () => {
  it('ocupa el ancho disponible, reserva aire antes de las acciones y centra las acciones en la fila', () => {
    const sessions = cssSource('sessions.css');
    const main = ruleBody(sessions, '.session__main');

    expect(ruleBody(sessions, '.session')).toContain('align-items: center');
    expect(main).toContain('flex: 1');
    expect(main).toContain('min-width: 0');
    expect(main).toContain('padding-right: 64px');
  });

  it('reduce la nota a una línea con desvanecido y control debajo', () => {
    const sessions = cssSource('sessions.css');
    const text = ruleBody(sessions, '.session__notes-text');
    const fade = ruleBody(
      sessions,
      '.session__notes--collapsible:not(.session__notes--expanded)::after',
    );
    const toggle = ruleBody(
      sessions,
      '.session__notes--collapsible:not(.session__notes--expanded) .session__notes-toggle',
    );

    expect(text).toContain('white-space: nowrap');
    expect(text).toContain('overflow: hidden');
    expect(fade).toContain('var(--note-fade-width)');
    expect(fade).toContain('linear-gradient');
    expect(fade).toContain('var(--surface)');
    expect(fade).toContain('height: 1.5em');
    expect(toggle).not.toContain('position: absolute');
    expect(toggle).toContain('display: block');
    expect(toggle).toContain('margin-top: 8px');
  });

  it('expande la nota con saltos de línea y el control debajo', () => {
    const sessions = cssSource('sessions.css');
    const text = ruleBody(sessions, '.session__notes--expanded .session__notes-text');
    const toggle = ruleBody(sessions, '.session__notes--expanded .session__notes-toggle');

    expect(text).toContain('white-space: pre-wrap');
    expect(text).toContain('overflow-wrap: anywhere');
    expect(toggle).not.toContain('position: absolute');
    expect(toggle).toContain('margin-top');
  });

  it('apila la fila en móvil sin centrar los hijos', () => {
    const sessions = cssSource('sessions.css');
    const media = sessions.slice(sessions.indexOf('@media (max-width: 560px)'));

    expect(ruleBody(media, '.session')).toContain('align-items: stretch');
    expect(ruleBody(media, '.session__main')).toContain('padding-right: 0');
  });
});

describe('fecha de referencia de Inicio', () => {
  it('alinea a la derecha el selector cuando no hay botones de periodo', () => {
    const stats = cssSource('stats.css');

    expect(ruleBody(stats, '.period-filter--end')).toContain('justify-content: flex-end');
  });
});

describe('tarjetas de Inicio', () => {
  it('no encadena márgenes dentro de la rejilla', () => {
    const cards = cssSource('cards.css');

    expect(ruleBody(cards, '.cards > .card + .card')).toContain('margin-top: 0');
  });

  it('atenúa las tarjetas que no son la meta al enfocar una fecha', () => {
    const cards = cssSource('cards.css');
    const rule = ruleBody(cards, '.cards--focused > .card:not(.goal-card)');

    expect(rule).toContain('opacity');
  });

  it('destaca el porcentaje de cumplimiento en su tarjeta', () => {
    const cards = cssSource('cards.css');

    expect(ruleBody(cards, '.compliance-card .metric__value')).toContain('font-size');
  });

  it('devuelve el color del texto al dato destacado de una pista', () => {
    const cards = cssSource('cards.css');

    expect(ruleBody(cards, '.metric__hint strong')).toContain('var(--text)');
  });

  it('centra el desglose de días y no separa el número de su unidad', () => {
    const cards = cssSource('cards.css');

    expect(ruleBody(cards, '.goal-breakdown li')).toContain('text-align: center');
    expect(ruleBody(cards, '.goal-breakdown__value')).toContain('white-space: nowrap');
  });

  it('amplía la línea de mejor racha respecto a las pistas y retira el porcentaje antiguo', () => {
    const cards = cssSource('cards.css');
    const stats = cssSource('stats.css');
    const hintSize = parseFloat(ruleBody(cards, '.metric__hint').match(/font-size:\s*([\d.]+)rem/)[1]);
    const streakRule = ruleBody(stats, '.goal-card__streak');
    const streakSize = parseFloat(streakRule.match(/font-size:\s*([\d.]+)rem/)[1]);

    expect(streakSize).toBeGreaterThan(hintSize);
    expect(stats).not.toContain('.goal-card__compliance');
  });

  it('estiliza el detalle de cumplimiento con filas compactas sin desbordar', () => {
    const stats = cssSource('stats.css');
    const row = ruleBody(stats, '.compliance-detail__row');
    const label = ruleBody(stats, '.compliance-detail__label');
    const value = ruleBody(stats, '.compliance-detail__value');

    expect(row).toContain('justify-content: space-between');
    expect(row).toContain('gap');
    expect(row).toContain('min-width: 0');
    expect(label).toContain('min-width: 0');
    expect(label).toContain('overflow-wrap: anywhere');
    expect(value).toContain('white-space: nowrap');
  });
});

describe('calendario de actividad adaptable (spec 013)', () => {
  it('centra la cuadrícula en su panel', () => {
    const heatmap = cssSource('heatmap.css');

    expect(ruleBody(heatmap, '.heatmap-panel--grid')).toContain('justify-content: center');
  });

  it('usa 7 columnas y celdas cuadradas en el calendario', () => {
    const heatmap = cssSource('heatmap.css');

    expect(ruleBody(heatmap, '.heatmap__calendar')).toContain(
      'grid-template-columns: repeat(7, minmax(0, 1fr))',
    );
    expect(ruleBody(heatmap, '.heatmap__calendar .heatmap__cell')).toContain('aspect-ratio: 1');
  });

  it('ocupa el ancho disponible sin desbordar', () => {
    const heatmap = cssSource('heatmap.css');

    expect(ruleBody(heatmap, '.heatmap--calendar')).toContain('width: 100%');
    expect(ruleBody(heatmap, '.heatmap--calendar .heatmap__body')).toContain('width: 100%');
    expect(ruleBody(heatmap, '.heatmap__calendar .heatmap__cell')).toContain('width: 100%');
  });

  it('limita 2 semanas al 78 % y separa sus filas', () => {
    const heatmap = cssSource('heatmap.css');
    const body = ruleBody(heatmap, '.heatmap--calendar-2w .heatmap__body');
    const calendar = ruleBody(heatmap, '.heatmap--calendar-2w .heatmap__calendar');

    expect(body).toContain('width: 78%');
    expect(body).toContain('margin-inline: auto');
    expect(calendar).toContain('row-gap: 10px');
  });

  it('reparte el mes en dos semanas por fila con separación', () => {
    const heatmap = cssSource('heatmap.css');

    expect(ruleBody(heatmap, '.heatmap__calendar-row')).toContain('gap: 12px');
    expect(ruleBody(heatmap, '.heatmap--calendar-month .heatmap__calendar')).toContain(
      'min(100%, calc(14 * var(--heatmap-calendar-cell) + 48px))',
    );
  });

  it('acota la celda del mes y da contraste al fondo base', () => {
    const heatmap = cssSource('heatmap.css');

    expect(rootMatch[1]).toContain('--heatmap-calendar-cell: 36px');
    expect(rootMatch[1]).toContain('--heatmap-base: #e2e8f0');
    expect(ruleBody(heatmap, '.heatmap__cell')).toContain('background: var(--heatmap-base)');
    expect(ruleBody(heatmap, '.heatmap__cell--l0')).toContain('background: var(--heatmap-base)');
    expect(heatmap).not.toContain('var(--track)');
  });

  it('permite que las etiquetas de mes hagan wrap', () => {
    const heatmap = cssSource('heatmap.css');
    const label = ruleBody(heatmap, '.heatmap__group-label');

    expect(label).toContain('white-space: normal');
    expect(label).toContain('overflow-wrap: anywhere');
    expect(label).toContain('text-align: center');
  });

  it('define el token de hoy y lo pinta con un anillo interior', () => {
    const heatmap = cssSource('heatmap.css');
    const today = ruleBody(heatmap, '.heatmap__cell--today');

    expect(rootMatch[1]).toContain('--heatmap-today:');
    expect(today).toContain('box-shadow: inset');
    expect(today).toContain('var(--heatmap-today)');
  });
});

describe('cronómetro en vivo (spec 011)', () => {
  it('usa dígitos monoespaciados y tabulares sin fuentes externas', () => {
    const live = cssSource('live.css');
    const clock = ruleBody(live, '.live-timer__clock');

    expect(clock).toContain('font-variant-numeric: tabular-nums');
    expect(clock).toContain('monospace');
    expect(styles).not.toContain('@font-face');
    // El SVG del selector es un data URI con el namespace de SVG en su interior;
    // no es una fuente ni una hoja externa, así que se excluye de la guarda.
    const withoutInlineSvg = styles.replace(/url\("data:[^"]*"\)/g, '');
    expect(withoutInlineSvg).not.toMatch(/fonts\.googleapis|https?:\/\//);
  });

  it('define el verde suave y el ancho de la tarjeta en los tokens y los usa', () => {
    const live = cssSource('live.css');

    expect(rootMatch[1]).toContain('--success-soft:');
    expect(rootMatch[1]).toContain('--success-border:');
    expect(rootMatch[1]).toContain('--live-timer-width: 360px');
    expect(ruleBody(live, '.live-timer--ready')).toContain('var(--success-soft)');
    expect(ruleBody(live, '.live-timer--below-min')).toContain('var(--danger-soft)');
    expect(ruleBody(live, '.live-timer')).toContain('var(--live-timer-width)');
  });

  it('mantiene las pestañas en la columna de marca y la tarjeta fuera del flujo', () => {
    const base = cssSource('base.css');
    const live = cssSource('live.css');

    expect(ruleBody(base, '.app__header')).toContain('display: flex');
    expect(ruleBody(base, '.app__brand')).toContain('flex-direction: column');
    expect(ruleBody(base, '.app__brand .tabs')).toContain('margin-top: 20px');
    expect(ruleBody(live, '.live-timer')).toContain('position: absolute');
    expect(ruleBody(live, '.live-timer')).toContain('var(--live-timer-top');
    expect(ruleBody(live, '.live-timer')).toContain('var(--live-timer-left');
    expect(ruleBody(live, '.live-start-anchor')).toContain('min-height');
    expect(ruleBody(live, '.app__actions-main')).toContain(
      'calc(var(--button-min-height) * 2 + 10px)',
    );
  });

  it('compacta los controles para que la tarjeta abierta tape menos contenido', () => {
    const live = cssSource('live.css');

    expect(rootMatch[1]).toContain('--live-timer-button-height:');
    expect(ruleBody(live, '.live-timer__controls')).toContain('margin-top: 0');
    expect(ruleBody(live, '.live-timer__controls .button')).toContain(
      'min-height: var(--live-timer-button-height)',
    );
    expect(ruleBody(live, '.live-timer__notices:empty')).toContain('display: none');
  });

  it('coloca el estado a la izquierda y el tema y el reloj a la derecha', () => {
    const live = cssSource('live.css');

    expect(ruleBody(live, '.live-timer__main')).toContain('display: flex');
    expect(ruleBody(live, '.live-timer__side')).toContain('flex-direction: column');
    expect(ruleBody(live, '.live-timer__toggle')).toContain('align-items: flex-end');
  });

  it('usa una sombra propia más suave que la de los modales', () => {
    const live = cssSource('live.css');
    const card = ruleBody(live, '.live-timer');

    expect(rootMatch[1]).toContain('--live-timer-shadow:');
    expect(card).toContain('box-shadow: var(--live-timer-shadow)');
    expect(card).not.toContain('var(--modal-shadow)');
  });

  it('anima la tarjeta completa y respeta la preferencia de movimiento reducido', () => {
    const live = cssSource('live.css');

    expect(live).toContain('@keyframes live-timer-expand');
    expect(live).toContain('@keyframes live-timer-collapse');
    expect(live).toContain('.live-timer--expanded');
    expect(styles).toContain('prefers-reduced-motion: reduce');
  });

  it('carga live.css antes de utilities.css', () => {
    const imports = importedFiles(readFileSync(indexPath, 'utf8'));

    expect(imports).toContain('live.css');
    expect(imports.indexOf('live.css')).toBeLessThan(imports.indexOf('utilities.css'));
  });

  it('compacta la cabecera en tabletas y estira pestañas y botones a la vez', () => {
    const base = cssSource('base.css');
    const tabs = cssSource('tabs.css');
    const live = cssSource('live.css');
    const baseStacked = base.slice(
      base.indexOf('@media (max-width: 799px)'),
      base.indexOf('@media (min-width: 760px) and (max-width: 799px)'),
    );
    const baseRow = base.slice(
      base.indexOf('@media (min-width: 760px) and (max-width: 799px)'),
      base.indexOf('@media (max-width: 759px)'),
    );
    const basePhone = base.slice(base.indexOf('@media (max-width: 759px)'));
    const tabsCompact = tabs.slice(
      tabs.indexOf('@media (max-width: 799px)'),
      tabs.indexOf('@media (max-width: 759px)'),
    );
    const tabsPhone = tabs.slice(
      tabs.indexOf('@media (max-width: 759px)'),
      tabs.indexOf('@media (max-width: 600px)'),
    );
    const tabletMedia = live.slice(
      live.indexOf('@media (max-width: 799px)'),
      live.indexOf('@media (max-width: 759px)'),
    );
    const narrowMedia = live.slice(
      live.indexOf('@media (max-width: 759px)'),
      live.indexOf('@media (max-width: 600px)'),
    );
    const phoneMedia = live.slice(live.indexOf('@media (max-width: 600px)'));

    // Tablet: por defecto la cabecera se apila y las acciones conservan su
    // tamaño; entre 760 y 799 px comparten una fila compacta.
    expect(ruleBody(baseStacked, '.app__header')).toContain('flex-direction: column');
    expect(ruleBody(baseStacked, '.app__actions')).toContain('justify-content: flex-end');
    expect(ruleBody(baseStacked, '.app__actions-main')).toContain('width: auto');
    expect(ruleBody(baseRow, '.app__header')).toContain('flex-direction: row');
    expect(ruleBody(baseRow, '.app__header')).not.toContain('justify-content: center');
    expect(ruleBody(baseRow, '.app__brand')).toContain('width: auto');
    expect(ruleBody(baseRow, '.app__actions')).toContain('width: auto');
    expect(ruleBody(tabsCompact, '.tabs__tab')).toContain('padding: 10px 12px');
    // A 759 px o menos, pestañas y botones pasan juntos a ancho completo.
    expect(ruleBody(basePhone, '.app__actions')).toContain('flex-direction: column');
    expect(ruleBody(basePhone, '.app__actions-main')).toContain('width: 100%');
    expect(ruleBody(tabsPhone, '.tabs')).toContain('width: 100%');
    expect(ruleBody(tabsPhone, '.tabs__tab')).toContain('flex: 1');
    // La copia invisible del botón reserva su ancho en escritorio y en la fila
    // compacta; solo desaparece cuando la cabecera se apila.
    expect(ruleBody(live, '.live-start-anchor')).toContain('visibility: hidden');
    expect(ruleBody(tabletMedia, '.live-start-anchor')).not.toContain('display: none');
    expect(ruleBody(narrowMedia, '.live-start-anchor')).toContain('display: none');
    // Tarjeta: barra fija en tabletas y en el flujo a 600 px o menos.
    expect(ruleBody(tabletMedia, '.live-timer')).toContain('position: fixed');
    expect(ruleBody(tabletMedia, '.live-timer')).toContain('bottom');
    expect(ruleBody(tabletMedia, '.app--live-timer')).toContain('padding-bottom');
    expect(ruleBody(phoneMedia, '.live-timer')).toContain('position: static');
    expect(ruleBody(phoneMedia, '.live-timer')).toContain('width: 100%');
    expect(ruleBody(phoneMedia, '.app--live-timer')).toContain('padding-bottom: 0');
  });
});
