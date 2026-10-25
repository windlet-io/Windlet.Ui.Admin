class NodeNames {
	byId = $state.raw<Record<string, string>>({});
}

export const nodeNames = new NodeNames();

export function rememberNodeNames(nodes: { node_id: string; name: string }[]): void {
	const next = { ...nodeNames.byId };
	let changed = false;
	for (const { node_id, name } of nodes) {
		if (next[node_id] !== name) {
			next[node_id] = name;
			changed = true;
		}
	}
	if (changed) nodeNames.byId = next;
}
