const palette = [
  '#88a6ae', '#cd9176', '#a7ae80', '#cbb16b', '#ab98ad',
  '#7c9a84', '#b18870', '#7389a4', '#b28391', '#aaa07b',
]

export function processColor(processId: string | null) {
  return processId ? palette[Number(processId.slice(1)) - 1] ?? '#beb29b' : '#ddd4c0'
}
