/**
 * Blockly para Silky: tema pixel, bloques propios, paleta y generador.
 *
 * El generador produce JavaScript asíncrono: cada bloque del robot es un
 * `await robot.<acción>()`, así el programa corre en orden y se puede detener
 * en cualquier momento (ver runtime.ts).
 */
import * as Blockly from 'blockly'
import { javascriptGenerator, Order } from 'blockly/javascript'
import * as Es from 'blockly/msg/es'
import { ROBOT_FACES, gallery } from '@/lib/faces'

Blockly.setLocale(Es as unknown as { [key: string]: string })

/* ------------------------------------------------------------------ */
/*  Tema                                                               */
/* ------------------------------------------------------------------ */

// Colores con buen contraste sobre el fondo oscuro del editor (#11132a) y
// con texto blanco legible. Secundario = más claro, terciario = borde oscuro.
const mix = (hex: string, to: number, amt: number) =>
  '#' +
  [1, 3, 5]
    .map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - amt) + to * amt))
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')
const style = (p: string) => ({
  colourPrimary: p,
  colourSecondary: mix(p, 255, 0.3),
  colourTertiary: mix(p, 0, 0.35),
})

const COLORS = {
  evento: '#c8811b',
  movimiento: '#d1495b',
  expresion: '#c2489a',
  sensor: '#1f9aa8',
  loop: '#3c9a5f',
  logic: '#4a78d0',
  math: '#6a5fd0',
  text: '#5f8aa8',
  variable: '#c0673a',
  procedure: '#8f52c8',
}

export const silkyTheme = Blockly.Theme.defineTheme('silky', {
  name: 'silky',
  base: Blockly.Themes.Classic,
  blockStyles: {
    evento_blocks: style(COLORS.evento),
    movimiento_blocks: style(COLORS.movimiento),
    expresion_blocks: style(COLORS.expresion),
    sensor_blocks: style(COLORS.sensor),
    loop_blocks: style(COLORS.loop),
    logic_blocks: style(COLORS.logic),
    math_blocks: style(COLORS.math),
    text_blocks: style(COLORS.text),
    variable_blocks: style(COLORS.variable),
    variable_dynamic_blocks: style(COLORS.variable),
    procedure_blocks: style(COLORS.procedure),
  },
  categoryStyles: {
    evento_category: { colour: COLORS.evento },
    movimiento_category: { colour: COLORS.movimiento },
    expresion_category: { colour: COLORS.expresion },
    sensor_category: { colour: COLORS.sensor },
    logic_category: { colour: COLORS.logic },
    loop_category: { colour: COLORS.loop },
    math_category: { colour: COLORS.math },
    text_category: { colour: COLORS.text },
    variable_category: { colour: COLORS.variable },
    procedure_category: { colour: COLORS.procedure },
  },
  componentStyles: {
    workspaceBackgroundColour: '#11132a',
    toolboxBackgroundColour: '#0b0c18',
    toolboxForegroundColour: '#efece6',
    flyoutBackgroundColour: '#1b1e36',
    flyoutForegroundColour: '#efece6',
    flyoutOpacity: 0.97,
    scrollbarColour: '#34385a',
    scrollbarOpacity: 1,
    insertionMarkerColour: '#ffffff',
    insertionMarkerOpacity: 0.35,
    cursorColour: '#d4566a',
    selectedGlowColour: '#ffffff',
  },
  fontStyle: { family: '"Pixelify Sans", "Trebuchet MS", sans-serif', weight: '500', size: 12 },
  startHats: true,
})

/* ------------------------------------------------------------------ */
/*  Bloques                                                            */
/* ------------------------------------------------------------------ */

export const POSES: Array<[string, string]> = [
  ['saludar', 'wave'],
  ['bailar', 'dance'],
  ['hacer reverencia', 'bow'],
  ['señalar', 'point'],
  ['hacer lagartijas', 'pushup'],
  ['nadar', 'swim'],
  ['hacerse el tierno', 'cute'],
  ['sacudirse', 'shake'],
  ['encogerse de hombros', 'shrug'],
  ['caminar de cangrejo', 'crab'],
  ['moverse como gusano', 'worm'],
  ['hacer algo raro', 'freaky'],
  ['hacerse el muerto', 'dead'],
]

const statement = { previousStatement: null, nextStatement: null }

Blockly.common.defineBlocksWithJsonArray([
  {
    type: 'silky_al_iniciar',
    message0: '▶ al iniciar',
    nextStatement: null,
    style: 'evento_blocks',
    tooltip: 'Aquí empieza el programa del robot.',
  },
  // ---- Movimiento
  {
    type: 'silky_caminar',
    message0: 'caminar %1 durante %2 segundos',
    args0: [
      { type: 'field_dropdown', name: 'DIR', options: [['adelante', 'forward'], ['atrás', 'backward']] },
      { type: 'input_value', name: 'SECS', check: 'Number' },
    ],
    inputsInline: true,
    ...statement,
    style: 'movimiento_blocks',
    tooltip: 'Camina el tiempo indicado y luego se detiene de pie.',
  },
  {
    type: 'silky_girar',
    message0: 'girar %1 durante %2 segundos',
    args0: [
      { type: 'field_dropdown', name: 'DIR', options: [['a la derecha', 'right'], ['a la izquierda', 'left']] },
      { type: 'input_value', name: 'SECS', check: 'Number' },
    ],
    inputsInline: true,
    ...statement,
    style: 'movimiento_blocks',
    tooltip: 'Gira en su lugar el tiempo indicado.',
  },
  {
    type: 'silky_pose',
    message0: 'hacer %1',
    args0: [{ type: 'field_dropdown', name: 'POSE', options: POSES }],
    ...statement,
    style: 'movimiento_blocks',
    tooltip: 'Hace una animación completa y espera a que termine.',
  },
  {
    type: 'silky_postura',
    message0: '%1',
    args0: [
      {
        type: 'field_dropdown',
        name: 'POSE',
        options: [['ponerse de pie', 'stand'], ['echarse a descansar', 'rest']],
      },
    ],
    ...statement,
    style: 'movimiento_blocks',
  },
  {
    type: 'silky_detener',
    message0: '■ detener movimiento',
    ...statement,
    style: 'movimiento_blocks',
  },
  {
    type: 'silky_esperar',
    message0: 'esperar %1 segundos',
    args0: [{ type: 'input_value', name: 'SECS', check: 'Number' }],
    inputsInline: true,
    ...statement,
    style: 'movimiento_blocks',
  },
  // ---- Cara (OLED)
  {
    type: 'silky_cara',
    message0: 'mostrar cara %1',
    args0: [
      { type: 'field_dropdown', name: 'FACE', options: ROBOT_FACES.map((f) => [f.label, f.id]) },
    ],
    ...statement,
    style: 'expresion_blocks',
    tooltip: 'Usa las caras animadas que ya trae el robot.',
  },
  {
    type: 'silky_texto',
    message0: 'mostrar texto %1',
    args0: [{ type: 'input_value', name: 'TEXT' }],
    inputsInline: true,
    ...statement,
    style: 'expresion_blocks',
    tooltip: 'Solo vista previa: el firmware del robot no puede mostrar texto.',
  },
  // ---- Sensores
  {
    type: 'silky_tiempo',
    message0: 'segundos desde el inicio',
    output: 'Number',
    style: 'sensor_blocks',
  },
])

/** "mostrar imagen": el menú se llena con la galería guardada en Imágenes. */
Blockly.Blocks['silky_imagen'] = {
  init(this: Blockly.Block) {
    const options = (): Array<[string, string]> =>
      gallery.items.length
        ? gallery.items.map((i) => [i.name, i.id])
        : [['(guarda una en Imágenes)', 'none']]
    this.appendDummyInput()
      .appendField('mostrar imagen')
      .appendField(new Blockly.FieldDropdown(options), 'IMG')
    this.setPreviousStatement(true)
    this.setNextStatement(true)
    this.setStyle('expresion_blocks')
    this.setTooltip('Solo vista previa: el firmware del robot no puede mostrar imágenes.')
  },
}

/* ------------------------------------------------------------------ */
/*  Paleta                                                             */
/* ------------------------------------------------------------------ */

const num = (n: number) => ({ shadow: { type: 'math_number', fields: { NUM: n } } })

export const FUNCTIONS_CATEGORY = 'SILKY_FUNCIONES'

export const toolbox: Blockly.utils.toolbox.ToolboxDefinition = {
  kind: 'categoryToolbox',
  contents: [
    {
      kind: 'category',
      name: 'Eventos',
      categorystyle: 'evento_category',
      contents: [{ kind: 'block', type: 'silky_al_iniciar' }],
    },
    {
      kind: 'category',
      name: 'Movimiento',
      categorystyle: 'movimiento_category',
      contents: [
        { kind: 'block', type: 'silky_caminar', inputs: { SECS: num(2) } },
        { kind: 'block', type: 'silky_girar', inputs: { SECS: num(1) } },
        { kind: 'block', type: 'silky_pose' },
        { kind: 'block', type: 'silky_postura' },
        { kind: 'block', type: 'silky_esperar', inputs: { SECS: num(1) } },
        { kind: 'block', type: 'silky_detener' },
      ],
    },
    {
      kind: 'category',
      name: 'Cara',
      categorystyle: 'expresion_category',
      contents: [
        // «mostrar texto» y «mostrar imagen» no están en la paleta: el firmware
        // solo muestra sus propias caras. Siguen definidos para poder abrir
        // programas viejos (corren solo en la vista previa).
        { kind: 'block', type: 'silky_cara' },
      ],
    },
    {
      kind: 'category',
      name: 'Sensores',
      categorystyle: 'sensor_category',
      contents: [{ kind: 'block', type: 'silky_tiempo' }],
    },
    { kind: 'sep' },
    {
      kind: 'category',
      name: 'Condiciones',
      categorystyle: 'logic_category',
      contents: [
        { kind: 'block', type: 'controls_if' },
        { kind: 'block', type: 'controls_if', extraState: { hasElse: true } },
        { kind: 'block', type: 'logic_compare' },
        { kind: 'block', type: 'logic_operation' },
        { kind: 'block', type: 'logic_negate' },
        { kind: 'block', type: 'logic_boolean' },
      ],
    },
    {
      kind: 'category',
      name: 'Ciclos',
      categorystyle: 'loop_category',
      contents: [
        { kind: 'block', type: 'controls_repeat_ext', inputs: { TIMES: num(4) } },
        { kind: 'block', type: 'controls_whileUntil' },
      ],
    },
    {
      kind: 'category',
      name: 'Números',
      categorystyle: 'math_category',
      contents: [
        { kind: 'block', type: 'math_number' },
        { kind: 'block', type: 'math_arithmetic', inputs: { A: num(1), B: num(1) } },
        { kind: 'block', type: 'math_random_int', inputs: { FROM: num(1), TO: num(10) } },
      ],
    },
    {
      kind: 'category',
      name: 'Texto',
      categorystyle: 'text_category',
      contents: [{ kind: 'block', type: 'text' }],
    },
    { kind: 'category', name: 'Variables', categorystyle: 'variable_category', custom: 'VARIABLE' },
    { kind: 'category', name: 'Funciones', categorystyle: 'procedure_category', custom: FUNCTIONS_CATEGORY },
  ],
}

/**
 * Categoría "Funciones" simplificada: solo funciones sin valor de retorno
 * (definir + llamar), que es lo que se usa en los retos.
 */
export function registerFunctionsCategory(ws: Blockly.WorkspaceSvg) {
  ws.registerToolboxCategoryCallback(FUNCTIONS_CATEGORY, (w) => {
    const items: Array<Record<string, unknown>> = [{ kind: 'block', type: 'procedures_defnoreturn' }]
    const [noReturn] = Blockly.Procedures.allProcedures(w)
    for (const [name, params] of noReturn) {
      items.push({ kind: 'block', type: 'procedures_callnoreturn', extraState: { name, params } })
    }
    return items as unknown as Blockly.utils.toolbox.FlyoutDefinition
  })
}

/* ------------------------------------------------------------------ */
/*  Generador                                                          */
/* ------------------------------------------------------------------ */

const gen = javascriptGenerator
gen.addReservedWords('robot')

const secs = (block: Blockly.Block) => gen.valueToCode(block, 'SECS', Order.NONE) || '0'
const q = (s: string) => JSON.stringify(s)

gen.forBlock['silky_al_iniciar'] = () => ''
gen.forBlock['silky_caminar'] = (b) => `await robot.move(${q(b.getFieldValue('DIR'))}, ${secs(b)});\n`
gen.forBlock['silky_girar'] = (b) => `await robot.move(${q(b.getFieldValue('DIR'))}, ${secs(b)});\n`
gen.forBlock['silky_pose'] = (b) => `await robot.pose(${q(b.getFieldValue('POSE'))});\n`
gen.forBlock['silky_postura'] = (b) => `await robot.pose(${q(b.getFieldValue('POSE'))});\n`
gen.forBlock['silky_detener'] = () => 'await robot.stop();\n'
gen.forBlock['silky_esperar'] = (b) => `await robot.wait(${secs(b)});\n`
gen.forBlock['silky_cara'] = (b) => `await robot.face(${q(b.getFieldValue('FACE'))});\n`
gen.forBlock['silky_texto'] = (b) =>
  `await robot.text(${gen.valueToCode(b, 'TEXT', Order.NONE) || "''"});\n`
gen.forBlock['silky_imagen'] = (b) => `await robot.image(${q(String(b.getFieldValue('IMG') ?? 'none'))});\n`
gen.forBlock['silky_tiempo'] = () => ['robot.elapsed()', Order.FUNCTION_CALL]

// Sin funciones auxiliares: así todas las `function` del código son del alumno.
gen.forBlock['math_random_int'] = (b) => {
  const from = gen.valueToCode(b, 'FROM', Order.NONE) || '0'
  const to = gen.valueToCode(b, 'TO', Order.NONE) || '0'
  return [`robot.random(${from}, ${to})`, Order.FUNCTION_CALL]
}

type ProcBlock = Blockly.Block & { getVars(): string[] }
type WithDefinitions = { definitions_: Record<string, string> }

// Las funciones del alumno son async para poder esperar al robot dentro de ellas.
const defineProcedure = (block: Blockly.Block) => {
  const name = gen.getProcedureName(block.getFieldValue('NAME'))
  const args = (block as ProcBlock).getVars().map((v) => gen.getVariableName(v))
  const body = gen.statementToCode(block, 'STACK')
  let ret = ''
  if (block.getInput('RETURN')) {
    ret = gen.valueToCode(block, 'RETURN', Order.NONE)
    ret = ret ? `${gen.INDENT}return ${ret};\n` : ''
  }
  ;(gen as unknown as WithDefinitions).definitions_['%' + name] =
    `async function ${name}(${args.join(', ')}) {\n${body}${ret}}`
  return null
}
gen.forBlock['procedures_defnoreturn'] = defineProcedure
gen.forBlock['procedures_defreturn'] = defineProcedure

const callArgs = (block: Blockly.Block) =>
  (block as ProcBlock)
    .getVars()
    .map((_, i) => gen.valueToCode(block, 'ARG' + i, Order.NONE) || 'null')
    .join(', ')

gen.forBlock['procedures_callnoreturn'] = (b) =>
  `await ${gen.getProcedureName(b.getFieldValue('NAME'))}(${callArgs(b)});\n`
gen.forBlock['procedures_callreturn'] = (b) => [
  `(await ${gen.getProcedureName(b.getFieldValue('NAME'))}(${callArgs(b)}))`,
  Order.AWAIT,
]

/**
 * Genera el programa a partir de los bloques "al iniciar" (las pilas sueltas
 * se ignoran) más las funciones definidas.
 *
 * `debug: true` agrega `await robot.step('<id>')` antes de cada bloque (para
 * resaltar, ir paso a paso y poder detener) y `await robot.tick()` en cada
 * vuelta de ciclo (para no congelar la página con ciclos infinitos).
 */
export function compileWorkspace(ws: Blockly.Workspace, debug = true) {
  gen.STATEMENT_PREFIX = debug ? 'await robot.step(%1);\n' : null
  gen.INFINITE_LOOP_TRAP = debug ? 'await robot.tick();\n' : null
  gen.init(ws)
  let body = ''
  let starts = 0
  for (const block of ws.getTopBlocks(true)) {
    if (!block.isEnabled()) continue
    if (block.type === 'silky_al_iniciar') {
      body += gen.blockToCode(block) as string
      starts++
    } else if (block.type.startsWith('procedures_def')) {
      gen.blockToCode(block)
    }
  }
  const code = gen.finish(body)
  gen.STATEMENT_PREFIX = null
  gen.INFINITE_LOOP_TRAP = null
  return { code, starts }
}

/* ------------------------------------------------------------------ */
/*  Programa de ejemplo (reto 04 · La patrulla cuadrada)               */
/* ------------------------------------------------------------------ */

type BlockJson = Record<string, unknown> & { next?: { block: BlockJson } }

const chain = (...blocks: BlockJson[]): BlockJson => {
  for (let i = 0; i < blocks.length - 1; i++) blocks[i]!.next = { block: blocks[i + 1]! }
  return blocks[0]!
}

const lados = { id: 'v_lados' }

export const exampleProgram = {
  blocks: {
    languageVersion: 0,
    blocks: [
      {
        type: 'procedures_defnoreturn',
        x: 420,
        y: 40,
        fields: { NAME: 'festejar' },
        inputs: {
          STACK: {
            block: chain(
              { type: 'silky_pose', fields: { POSE: 'dance' } },
              { type: 'silky_cara', fields: { FACE: 'love' } },
            ),
          },
        },
      },
      chain(
        { type: 'silky_al_iniciar', x: 24, y: 24 },
        { type: 'silky_cara', fields: { FACE: 'happy' } },
        {
          type: 'variables_set',
          fields: { VAR: lados },
          inputs: { VALUE: { block: { type: 'math_number', fields: { NUM: 0 } } } },
        },
        {
          type: 'controls_repeat_ext',
          inputs: {
            TIMES: num(4),
            DO: {
              block: chain(
                { type: 'silky_caminar', fields: { DIR: 'forward' }, inputs: { SECS: num(2) } },
                { type: 'silky_girar', fields: { DIR: 'right' }, inputs: { SECS: num(1) } },
                { type: 'math_change', fields: { VAR: lados }, inputs: { DELTA: num(1) } },
              ),
            },
          },
        },
        {
          type: 'controls_if',
          inputs: {
            IF0: {
              block: {
                type: 'logic_compare',
                fields: { OP: 'EQ' },
                inputs: {
                  A: { block: { type: 'variables_get', fields: { VAR: lados } } },
                  B: { block: { type: 'math_number', fields: { NUM: 4 } } },
                },
              },
            },
            DO0: {
              block: chain(
                { type: 'silky_cara', fields: { FACE: 'excited' } },
                { type: 'silky_esperar', inputs: { SECS: num(2) } },
                { type: 'procedures_callnoreturn', extraState: { name: 'festejar' } },
              ),
            },
          },
        },
      ),
    ],
  },
  variables: [{ name: 'lados', id: 'v_lados' }],
}
