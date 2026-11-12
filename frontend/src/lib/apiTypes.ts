export type ComputeApi = 'cuda' | 'rocm' | 'one-api' | 'metal' | 'vulkan' | 'cpu';

export interface Compute {
	api: ComputeApi | string;
	version?: string;
}

export interface DeviceAvailability {
	state: 'free' | 'busy';
	until?: string;
	reason?: string;
}

export type Isolation = 'process' | 'container' | 'user-namespace' | 'vm';

export interface Device {
	id: string;
	vendor: string;
	name: string;
	memory: { total_bytes: number; free_bytes: number };
	compute: Compute[];
	temperature_c: number | null;
	power_w: number | null;
	utilisation_pct: number | null;
	slicing?: 'none' | 'mig';
	isolation?: Isolation;
	availability?: DeviceAvailability;
}

export type NodeState = 'registered' | 'up' | 'lost';

export type NodeStatus = 'onboarding' | 'onboarded' | 'open' | 'closed' | 'retired';

export type FleetOwner = { kind: 'fleet' } | { kind: 'hosted'; account: string };

export type LiveOrderPhase = 'queued' | 'pulling' | 'running';

export interface FleetOrder {
	order: string;
	account: string;
	size: string | null;
	asked?: string | null;
	phase: LiveOrderPhase;
	device: string | null;
	started_at: string | null;
}

export interface FleetNode {
	node_id: string;
	name: string;
	owner: FleetOwner;
	status: NodeStatus | null;
	on_market: boolean;
	holds_key: boolean;
	state: NodeState;
	driver: string | null;
	build: string | null;
	registered_at: string;
	observed_at: string | null;
	devices: Device[];
	download_bytes_per_second?: number | null;
	download_measured_at?: string | null;
	link_mbps?: number | null;
	sizes?: DeviceSizes[];
	orders: FleetOrder[];
}

export interface DeviceSizes {
	device: string;
	device_name: string | null;
	offer: string | null;
}

export interface FleetNodes {
	nodes: FleetNode[];
}

export type JobPhase = 'queued' | 'pulling' | 'running' | 'ended';

export type JobOutcome = 'finished' | 'failed' | 'stopped' | 'lost';

export interface FleetJob {
	order: string;
	account: string;
	size: string | null;
	asked?: string | null;
	phase: JobPhase;
	device: string | null;
	image: string | null;
	queued_at: string;
	placed_at: string | null;
	started_at: string | null;
	ended_at: string | null;
	outcome: JobOutcome | null;
	reason: string | null;
}

export interface NodeKey {
	label: string;
	created_at: string | null;
	last_used_at: string | null;
	revoked_at: string | null;
}

export interface FleetNodeDetail {
	node: FleetNode;
	jobs: FleetJob[];
	jobs_truncated: boolean;
	key: NodeKey | null;
}

export interface CloudEventEnvelope {
	id: string;
	type: string;
	time: string;
	source?: string;
	subject?: string;
	correlationid?: string;
	data: Record<string, unknown>;
}

export interface AdminRegistration {
	registrationId: string;
	agentLabel: string;
	userCode: string;
	expiresAt: string;
	keyModel: string;
}

export interface AdministratorEntry {
	adminId: string;
	email: string | null;
	keyLabel: string;
	keyCreatedAt: string | null;
	self: boolean;
}

export interface Administrators {
	administrators: AdministratorEntry[];
}

export interface OwnAgentKey {
	label: string;
	created_at: string | null;
}

export interface Profile {
	key: OwnAgentKey | null;
}

export interface CommandAccepted {
	id: string | null;
	correlationId: string;
}

export interface PlatformSettingEntry {
	name: string;
	category: string;
	label: string;
	description: string;
	type: 'integer';
	unit: string;
	value: number;
	default: number;
	minimum: number;
	maximum: number;
	is_default: boolean;
	set_by: string | null;
	set_by_self: boolean;
	set_at: string | null;
}

export interface PlatformTextSettingEntry extends Omit<PlatformSettingEntry, 'type' | 'value' | 'default' | 'minimum' | 'maximum'> {
	type: 'sites' | 'text';
	value: string;
	default: string;
	minimum: null;
	maximum: null;
}

export interface PlatformSettingsAnswer {
	settings: (PlatformSettingEntry | PlatformTextSettingEntry)[];
}

interface SettingFacts {
	name: string;
	category: string;
	label: string;
	description: string;
	is_default: boolean;
	set_by_you: boolean;
	set_at: string | null;
}

export interface NumberSetting extends SettingFacts {
	kind: 'number';
	unit: string;
	currency: string;
	value: number;
	default: number;
	minimum: number;
	maximum: number;
}

export interface TextSetting extends SettingFacts {
	kind: 'text';
	list: boolean;
	value: string;
	default: string;
}

export type PlatformSetting = NumberSetting | TextSetting;

export interface AccountSettingEntry {
	name: string;
	label: string;
	description: string;
	unit: string;
	global: number;
	override: number | null;
	value: number;
	minimum: number;
	maximum: number;
	set_by: string | null;
	set_by_self: boolean;
	set_at: string | null;
}

export interface AccountSettingsAnswer {
	account: string;
	settings: AccountSettingEntry[];
}

export interface PlatformSettings {
	settings: PlatformSetting[];
	account?: { id: string; settings: NumberSetting[] } | null;
	refused?: string | null;
}

export interface LogCount {
	name: string;
	count: number;
}

export interface LogBucket {
	at: string;
	lines: number;
	errors: number;
}

export interface LogSummary {
	from: string;
	to: string;
	lines: number;
	errors: number;
	services: LogCount[];
	levels: LogCount[];
	bucket: string;
	timeline: LogBucket[];
}

export interface LogLine {
	at: string;
	service: string;
	level: string;
	correlationId: string | null;
	commandType: string | null;
	message: string;
	errorType: string | null;
	errorMessage: string | null;
	stackTrace: string | null;
	logger: string | null;
	pod: string | null;
	node: string | null;
	image: string | null;
}

export interface LogLinesAnswer {
	lines: LogLine[];
	after: string | null;
}

export interface LogsAnswer {
	summary: LogSummary | null;
	lines: LogLine[];
	after: string | null;
}

export interface AccountPriceEntry {
	name: string;
	label: string;
	description: string;
	unit: string;
	global: number;
	override: number | null;
	value: number;
	minimum: number;
	maximum: number;
	set_by: string | null;
	set_by_self: boolean;
	set_at: string | null;
}

export interface AccountPricesAnswer {
	account: string;
	amounts: AccountPriceEntry[];
}

export interface PriceAmount {
	name: string;
	label: string;
	description: string;
	value: number;
	minimum: number;
	maximum: number;
	global: number | null;
	override: number | null;
	set_by_you: boolean;
	set_at: string | null;
}

export interface Prices {
	currency: string;
	amounts: PriceAmount[];
	accounts: string[];
	account: { id: string; amounts: PriceAmount[] } | null;
	refused: string | null;
}

export interface OpenSupportThread {
	account: string;
	waiting_since: string | null;
	last_message_at: string | null;
	last_message: string;
	page: string | null;
	messages: number;
	unanswered: number;
}

export interface SupportFeedback {
	id: string;
	account: string;
	message: string;
	page: string | null;
	context: Record<string, string>;
	trail: string[];
	at: string;
}

export interface SupportInbox {
	waiting: number;
	threads: OpenSupportThread[];
	feedbacks: SupportFeedback[];
}

export type SupportEmail = 'sent' | 'refused' | 'closed' | null;

export interface SupportMessage {
	id: string;
	author: 'user' | 'support';
	message: string;
	page: string | null;
	context: Record<string, string>;
	trail: string[];
	at: string;
	answered_by: string | null;
	answered_by_self: boolean;
	email: SupportEmail;
}

export interface SupportThread {
	account: string;
	messages: SupportMessage[];
	last_author: 'user' | 'support' | null;
}

export type OfferComputeApi = 'cuda' | 'rocm';

export interface MenuCompute {
	api: string;
	version: string | null;
}

export interface MenuOffer {
	id: string;
	model: string;
	title: string;
	description: string | null;
	device_names: string[];
	memory_bytes: number;
	compute: MenuCompute;
	host_memory_bytes: number | null;
	disk_bytes: number | null;
	price_per_second: number;
	price_per_hour: number;
	cards: number;
}

export interface MenuFilter {
	id: string;
	description: string | null;
	memory_bytes: number;
	compute: MenuCompute;
	host_memory_bytes: number | null;
	disk_bytes: number | null;
	offers: string[];
	price_per_second: { low: number; high: number };
	price_per_hour: { low: number; high: number };
}

export interface MenuListSet {
	set_by: string | null;
	set_at: string;
}

export interface UnsoldDevice {
	device_name: string;
	cards: number;
}

export interface OffersAnswer {
	currency: string;
	offers: MenuOffer[];
	filters: MenuFilter[];
	offers_set: MenuListSet | null;
	filters_set: MenuListSet | null;
	unsold: UnsoldDevice[];
}

export interface MenuOffers {
	currency: string;
	offers: MenuOffer[];
	filters: MenuFilter[];
	offers_set_at: string | null;
	filters_set_at: string | null;
	unsold: UnsoldDevice[];
}

export interface SetOffer {
	Id: string;
	Model: string;
	Description?: string;
	DeviceNames: string[];
	MemoryBytes: number;
	ComputeApi: OfferComputeApi;
	ComputeVersion?: string;
	HostMemoryBytes?: number;
	DiskBytes?: number;
	PricePerSecond: number;
}

export interface SetFilter {
	Id: string;
	Description?: string;
	MemoryBytes: number;
	ComputeApi: OfferComputeApi;
	ComputeVersion?: string;
	HostMemoryBytes?: number;
	DiskBytes?: number;
}

export interface SetOffersData {
	Offers?: SetOffer[];
	Filters?: SetFilter[];
}

export interface SiteDay {
	date: string;
	users: number;
}

export interface SitePage {
	path: string;
	views: number;
	users: number;
}

export interface SiteEvent {
	name: string;
	count: number;
}

export interface SiteCountry {
	country: string;
	users: number;
}

export interface SiteDeviceCategory {
	category: string;
	users: number;
}

export interface SiteSource {
	channel: string;
	source: string;
	users: number;
}

export interface SiteAnalytics {
	configured: true;
	days: number;
	from: string;
	to: string;
	realtime_users: number;
	active_users: number;
	daily: SiteDay[];
	top_pages: SitePage[];
	top_events: SiteEvent[];
	realtime_countries: SiteCountry[];
	countries: SiteCountry[];
	device_categories: SiteDeviceCategory[];
	sources: SiteSource[];
}

export type SiteAnalyticsAnswer = SiteAnalytics | { configured: false };
