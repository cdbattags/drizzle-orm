import { entityKind, is } from '~/entity.ts';
import { QueryPromise } from '~/query-promise.ts';
import type { RunnableQuery } from '~/runnable-query.ts';
import type { SurrealDBDialect, SurrealDBReturnMode } from '~/surrealdb-core/dialect.ts';
import type {
	AnySurrealDBQueryResultHKT,
	PreparedQueryHKTBase,
	PreparedQueryKind,
	SurrealDBPreparedQueryConfig,
	SurrealDBQueryResultHKT,
	SurrealDBQueryResultKind,
	SurrealDBSession,
} from '~/surrealdb-core/session.ts';
import type { SurrealDBTable } from '~/surrealdb-core/table.ts';
import type { Query, SQLWrapper } from '~/sql/sql.ts';
import { Param, SQL, sql } from '~/sql/sql.ts';
import { orderSelectedFields } from '~/utils.ts';
import type { SurrealDBColumn } from '../columns/common.ts';
import { extractUsedTable } from '../utils.ts';
import type { SelectedFields, SelectedFieldsOrdered } from './select.types.ts';

export interface SurrealDBRelateConfig {
	from: SQL;
	relation: SurrealDBTable;
	to: SQL;
	content?: Record<string, SQL | Param>;
	returning?: SelectedFieldsOrdered;
	returnMode?: SurrealDBReturnMode;
}

export class SurrealDBRelateBuilder<
	TQueryResult extends SurrealDBQueryResultHKT,
	TPreparedQueryHKT extends PreparedQueryHKTBase,
> {
	static readonly [entityKind]: string = 'SurrealDBRelateBuilder';

	private config: SurrealDBRelateConfig;

	constructor(
		from: SQL,
		relation: SurrealDBTable,
		to: SQL,
		private session: SurrealDBSession,
		private dialect: SurrealDBDialect,
	) {
		this.config = { from, relation, to };
	}

	content(data: Record<string, unknown>): this {
		const mapped: Record<string, SQL | Param> = {};
		for (const [key, value] of Object.entries(data)) {
			mapped[key] = is(value, SQL) ? value : new Param(value);
		}
		this.config.content = mapped;
		return this;
	}

	returning(): this;
	returning(mode: SurrealDBReturnMode): this;
	returning(fields: SelectedFields): this;
	returning(modeOrFields?: SurrealDBReturnMode | SelectedFields): this {
		if (typeof modeOrFields === 'string') {
			this.config.returnMode = modeOrFields;
		} else if (modeOrFields) {
			this.config.returning = orderSelectedFields<SurrealDBColumn>(modeOrFields);
		} else {
			this.config.returnMode = 'after';
		}
		return this;
	}

	/** @internal */
	getSQL(): SQL {
		return this.dialect.buildRelateQuery(this.config);
	}

	toSQL(): Query {
		const { typings: _typings, ...rest } = this.dialect.sqlToQuery(this.getSQL());
		return rest;
	}

	prepare() {
		return this.session.prepareQuery(
			this.dialect.sqlToQuery(this.getSQL()),
			this.config.returning,
			undefined,
			undefined,
			undefined,
			{
				type: 'insert',
				tables: extractUsedTable(this.config.relation),
			},
		);
	}

	async execute(placeholderValues?: Record<string, unknown>): Promise<unknown> {
		return (this.prepare() as any).execute(placeholderValues);
	}
}
