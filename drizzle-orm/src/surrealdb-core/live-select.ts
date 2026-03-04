import type { SQL } from '~/sql/sql.ts';
import type { SurrealDBColumn } from './columns/common.ts';
import type { SurrealDBTable } from './table.ts';

export interface SurrealDBLiveSelectConfig {
	table: SurrealDBTable;
	fields?: Record<string, unknown>;
	where?: SQL;
}

export type SurrealDBLiveSelectCallback<T = unknown> = (data: {
	action: 'CREATE' | 'UPDATE' | 'DELETE';
	result: T;
}) => void;

export interface SurrealDBLiveSelectSubscription {
	unsubscribe(): Promise<void>;
	readonly id: string;
}

export interface SurrealDBLiveSelectBuilder<TTable extends SurrealDBTable> {
	from(table: TTable): SurrealDBLiveSelectChain<TTable>;
}

export interface SurrealDBLiveSelectChain<TTable extends SurrealDBTable> {
	where(condition: SQL): SurrealDBLiveSelectChain<TTable>;
	subscribe(callback: SurrealDBLiveSelectCallback): Promise<SurrealDBLiveSelectSubscription>;
}

/**
 * Stub implementation for LIVE SELECT. Throws at runtime.
 * The types are defined for future implementation.
 */
export function createLiveSelectStub(): never {
	throw new Error(
		'LIVE SELECT is not yet implemented in the SurrealDB Drizzle dialect. '
		+ 'This API surface is reserved for future use.',
	);
}
