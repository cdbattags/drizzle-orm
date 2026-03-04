import { entityKind } from '~/entity.ts';
import { QueryPromise } from '~/query-promise.ts';
import { SelectionProxyHandler } from '~/selection-proxy.ts';
import type { SurrealDBDialect } from '~/surrealdb-core/dialect.ts';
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
import type { Placeholder, Query, SQL, SQLWrapper } from '~/sql/sql.ts';
import type { Subquery } from '~/subquery.ts';
import { Table } from '~/table.ts';
import { orderSelectedFields, type ValueOrArray } from '~/utils.ts';
import type { SurrealDBColumn } from '../columns/common.ts';
import { extractUsedTable } from '../utils.ts';
import type { SelectedFields, SelectedFieldsOrdered } from './select.types.ts';
import type { SurrealDBReturnMode } from '~/surrealdb-core/dialect.ts';

export type SurrealDBDeleteWithout<
	T extends AnySurrealDBDeleteBase,
	TDynamic extends boolean,
	K extends keyof T & string,
> = TDynamic extends true ? T
	: Omit<
		SurrealDBDeleteBase<
			T['_']['table'],
			T['_']['queryResult'],
			T['_']['preparedQueryHKT'],
			TDynamic,
			T['_']['excludedMethods'] | K
		>,
		T['_']['excludedMethods'] | K
	>;

export type SurrealDBDelete<
	TTable extends SurrealDBTable = SurrealDBTable,
	TQueryResult extends SurrealDBQueryResultHKT = AnySurrealDBQueryResultHKT,
	TPreparedQueryHKT extends PreparedQueryHKTBase = PreparedQueryHKTBase,
> = SurrealDBDeleteBase<TTable, TQueryResult, TPreparedQueryHKT, true, never>;

export interface SurrealDBDeleteBuilderConfig {
	where?: SQL | undefined;
	limit?: number | Placeholder;
	orderBy?: (SurrealDBColumn | SQL | SQL.Aliased)[];
	table: SurrealDBTable;
	returning?: SelectedFieldsOrdered;
	returnMode?: SurrealDBReturnMode;
	withList?: Subquery[];
}

export type SurrealDBDeletePrepare<T extends AnySurrealDBDeleteBase> = PreparedQueryKind<
	T['_']['preparedQueryHKT'],
	SurrealDBPreparedQueryConfig & {
		execute: SurrealDBQueryResultKind<T['_']['queryResult'], never>;
		iterator: never;
	},
	true
>;

type SurrealDBDeleteDynamic<T extends AnySurrealDBDeleteBase> = SurrealDBDelete<
	T['_']['table'],
	T['_']['queryResult'],
	T['_']['preparedQueryHKT']
>;

type AnySurrealDBDeleteBase = SurrealDBDeleteBase<any, any, any, any, any>;

export interface SurrealDBDeleteBase<
	TTable extends SurrealDBTable,
	TQueryResult extends SurrealDBQueryResultHKT,
	TPreparedQueryHKT extends PreparedQueryHKTBase,
	TDynamic extends boolean = false,
	TExcludedMethods extends string = never,
> extends QueryPromise<SurrealDBQueryResultKind<TQueryResult, never>> {
	readonly _: {
		readonly table: TTable;
		readonly queryResult: TQueryResult;
		readonly preparedQueryHKT: TPreparedQueryHKT;
		readonly dynamic: TDynamic;
		readonly excludedMethods: TExcludedMethods;
	};
}

export class SurrealDBDeleteBase<
	TTable extends SurrealDBTable,
	TQueryResult extends SurrealDBQueryResultHKT,
	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	TPreparedQueryHKT extends PreparedQueryHKTBase,
	TDynamic extends boolean = false,
	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	TExcludedMethods extends string = never,
> extends QueryPromise<SurrealDBQueryResultKind<TQueryResult, never>> implements SQLWrapper {
	static override readonly [entityKind]: string = 'SurrealDBDelete';

	private config: SurrealDBDeleteBuilderConfig;

	constructor(
		private table: TTable,
		private session: SurrealDBSession,
		private dialect: SurrealDBDialect,
		withList?: Subquery[],
	) {
		super();
		this.config = { table, withList };
	}

	where(where: SQL | undefined): SurrealDBDeleteWithout<this, TDynamic, 'where'> {
		this.config.where = where;
		return this as any;
	}

	orderBy(
		builder: (deleteTable: TTable) => ValueOrArray<SurrealDBColumn | SQL | SQL.Aliased>,
	): SurrealDBDeleteWithout<this, TDynamic, 'orderBy'>;
	orderBy(...columns: (SurrealDBColumn | SQL | SQL.Aliased)[]): SurrealDBDeleteWithout<this, TDynamic, 'orderBy'>;
	orderBy(
		...columns:
			| [(deleteTable: TTable) => ValueOrArray<SurrealDBColumn | SQL | SQL.Aliased>]
			| (SurrealDBColumn | SQL | SQL.Aliased)[]
	): SurrealDBDeleteWithout<this, TDynamic, 'orderBy'> {
		if (typeof columns[0] === 'function') {
			const orderBy = columns[0](
				new Proxy(
					this.config.table[Table.Symbol.Columns],
					new SelectionProxyHandler({ sqlAliasedBehavior: 'alias', sqlBehavior: 'sql' }),
				) as any,
			);

			const orderByArray = Array.isArray(orderBy) ? orderBy : [orderBy];
			this.config.orderBy = orderByArray;
		} else {
			const orderByArray = columns as (SurrealDBColumn | SQL | SQL.Aliased)[];
			this.config.orderBy = orderByArray;
		}
		return this as any;
	}

	limit(limit: number | Placeholder): SurrealDBDeleteWithout<this, TDynamic, 'limit'> {
		this.config.limit = limit;
		return this as any;
	}

	returning(): SurrealDBDeleteWithout<this, TDynamic, 'returning'>;
	returning(mode: SurrealDBReturnMode): SurrealDBDeleteWithout<this, TDynamic, 'returning'>;
	returning(fields: SelectedFields): SurrealDBDeleteWithout<this, TDynamic, 'returning'>;
	returning(modeOrFields?: SurrealDBReturnMode | SelectedFields): SurrealDBDeleteWithout<this, TDynamic, 'returning'> {
		if (typeof modeOrFields === 'string') {
			this.config.returnMode = modeOrFields;
		} else if (modeOrFields) {
			this.config.returning = orderSelectedFields<SurrealDBColumn>(modeOrFields);
		} else {
			this.config.returnMode = 'after';
		}
		return this as any;
	}

	/** @internal */
	getSQL(): SQL {
		return this.dialect.buildDeleteQuery(this.config);
	}

	toSQL(): Query {
		const { typings: _typings, ...rest } = this.dialect.sqlToQuery(this.getSQL());
		return rest;
	}

	prepare(): SurrealDBDeletePrepare<this> {
		return this.session.prepareQuery(
			this.dialect.sqlToQuery(this.getSQL()),
			this.config.returning,
			undefined,
			undefined,
			undefined,
			{
				type: 'delete',
				tables: extractUsedTable(this.config.table),
			},
		) as SurrealDBDeletePrepare<this>;
	}

	override execute: ReturnType<this['prepare']>['execute'] = (placeholderValues) => {
		return this.prepare().execute(placeholderValues);
	};

	private createIterator = (): ReturnType<this['prepare']>['iterator'] => {
		const self = this;
		return async function*(placeholderValues) {
			yield* self.prepare().iterator(placeholderValues);
		};
	};

	iterator = this.createIterator();

	$dynamic(): SurrealDBDeleteDynamic<this> {
		return this as any;
	}
}
