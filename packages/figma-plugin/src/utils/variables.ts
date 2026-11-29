// Figma keeps a deleted variable reachable by id, name and values included,
// and Variable has no flag that says it was deleted. Only the live list tells:
// a local variable that getLocalVariablesAsync no longer returns is deleted.
// A library variable (remote) is never in that list and counts as live.
export async function isDeletedVariable(variable: Variable): Promise<boolean> {
  if (variable.remote) return false;
  const live = await figma.variables.getLocalVariablesAsync();
  return !live.some((v) => v.id === variable.id);
}

export function deletedVariableMessage(variable: Variable, label = "Variable"): string {
  return (
    `${label} "${variable.name}" (${variable.id}) was deleted from this file. Figma still finds it by id, ` +
    `but it is not one of the file's variables — pick a live one (manage_variables action:list).`
  );
}

// For a command that acts on a variable the caller named by id: one that is
// missing or deleted is refused, so nothing is written to or bound to a
// variable the designer already removed.
export async function requireLiveVariable(id: string, label = "Variable"): Promise<Variable> {
  const variable = await figma.variables.getVariableByIdAsync(id);
  if (!variable) throw new Error(`${label} not found: ${id}`);
  if (await isDeletedVariable(variable)) throw new Error(deletedVariableMessage(variable, label));
  return variable;
}
