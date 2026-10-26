export interface CloudEvent<T extends Record<string, unknown>> {
	specversion: '1.0';
	id: string;
	source: string;
	type: string;
	datacontenttype: 'application/json';
	dataschema: string;
	time: string;
	data: T;
}

export function createCloudEvent<T extends Record<string, unknown>>({
	source,
	type,
	dataschema,
	payload
}: {
	source: string;
	type: string;
	dataschema: string;
	payload: T;
}): CloudEvent<T> {
	return {
		specversion: '1.0',
		id: crypto.randomUUID(),
		source,
		type,
		datacontenttype: 'application/json',
		dataschema,
		time: new Date().toISOString(),
		data: payload
	};
}
