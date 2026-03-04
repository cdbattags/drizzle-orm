import type { GetColumnData } from '~/column.ts';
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
import { mapUpdateSet, orderSelectedFields, type UpdateSet, type ValueOrArray } from '~/utils.ts';
import type { SurrealDBColumn } from '../columns/common.ts';
import { extractUsedTable } from '../utils.ts';
import type { SelectedFields, SelectedFieldsOrdered } from './select.types.ts';
import type { SurrealDBReturnMode } from '~/surrealdb-core/dialect.ts';

export interface SurrealDBUpdateBuilderConfig {
	where?: SQL | undefined;
	limit?: number | Placeholder;
	orderBy?: (SurrealDBColumn | SQL | SQL.Aliased)[];
	set: UpdateSet;
	updateMode: 'set' | 'content' | 'merge';
	table: SurrealDBTable;
	returning?: SelectedFieldsOrdered;
	returnMode?: SurrealDBReturnMode;
	withList?: Subquery[];
}

export type SurrealDBUpdateSetSource<TTable extends SurrealDBTable> =
	& {
		[Key in keyof TTable['$inferInsert']]?:
			| GetColumnData<TTable['_']['columns'][Key], 'query'>
			| SQL
			| undefined;
	}
	& {};

export class SurrealDBUpdateBuilder<
	TTable extends SurrealDBTable,
	TQueryResult extends SurrealDBQueryResultHKT,
	TPreparedQueryHKT extends PreparedQueryHKTBase,
> {
	static readonly [entityKind]: string = 'SurrealDBUpdateBuilder';

	declare readonly _: {
		readonly table: TTable;
	};

	constructor(
		private table: TTable,
		private session: SurrealDBSession,
		private dialect: SurrealDBDialect,
		private withList?: Subquery[],
	) {}

	set(values: SurrealDBUpdateSetSource<TTable>): SurrealDBUpdateBase<TTable, TQueryResult, TPreparedQueryHKT> {
		return new SurrealDBUpdateBase(this.table, mapUpdateSet(this.table, values), 'set', this.session, this.dialect, this.withList);
	}

	content(values: SurrealDBUpdateSetSource<TTable>): SurrealDBUpdateBase<TTable, TQueryResult, TPreparedQueryHKT> {
		return new SurrealDBUpdateBase(this.table, mapUpdateSet(this.table, values), 'content', this.session, this.dialect, this.withList);
	}

	merge(values: SurrealDBUpdateSetSource<TTable>): SurrealDBUpdateBase<TTable, TQueryResult, TPreparedQueryHKT> {
		return new SurrealDBUpdateBase(this.table, mapUpdateSet(this.table, values), 'merge', this.session, this.dialect, this.withList);
	}
}

export type SurrealDBUpdateWithout<
	T extends AnySurrealDBUpdateBase,
	TDynamic extends boolean,
	K extends keyof T & string,
> = TDynamic extends true ? T : Omit<
	SurrealDBUpdateBase<
		T['_']['table'],
		T['_']['queryResult'],
		T['_']['preparedQueryHKT'],
		TDynamic,
		T['_']['excludedMethods'] | K
	>,
	T['_']['excludedMethods'] | K
>;

export type SurrealDBUpdatePrepare<T extends AnySurrealDBUpdateBase> = PreparedQueryKind<
	T['_']['preparedQueryHKT'],
	SurrealDBPreparedQueryConfig & {
		execute: SurrealDBQueryResultKind<T['_']['queryResult'], never>;
		iterator: never;
	},
	true
>;

export type SurrealDBUpdateDynamic<T extends AnySurrealDBUpdateBase> = SurrealDBUpdate<
	T['_']['table'],
	T['_']['queryResult'],
	T['_']['preparedQueryHKT']
>;

export type SurrealDBUpdate<
	TTable extends SurrealDBTable = SurrealDBTable,
	TQueryResult extends SurrealDBQueryResultHKT = AnySurrealDBQueryResultHKT,
	TPreparedQueryHKT extends PreparedQueryHKTBase = PreparedQueryHKTBase,
> = SurrealDBUpdateBase<TTable, TQueryResult, TPreparedQueryHKT, true, never>;

export type AnySurrealDBUpdateBase = SurrealDBUpdateBase<any, any, any, any, any>;

export interface SurrealDBUpdateBase<
	TTable extends SurrealDBTable,
	TQueryResult extends SurrealDBQueryResultHKT,
	TPreparedQueryHKT extends PreparedQueryHKTBase,
	TDynamic extends boolean = false,
	TExcludedMethods extends string = never,
> extends QueryPromise<SurrealDBQueryResultKind<TQueryResult, never>>, SQLWrapper {
	readonly _: {
		readonly table: TTable;
		readonly queryResult: TQueryResult;
		readonly preparedQueryHKT: TPreparedQueryHKT;
		readonly dynamic: TDynamic;
		readonly excludedMethods: TExcludedMethods;
	};
}

export class SurrealDBUpdateBase<
	TTable extends SurrealDBTable,
	TQueryResult extends SurrealDBQueryResultHKT,
	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	TPreparedQueryHKT extends PreparedQueryHKTBase,
	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	TDynamic extends boolean = false,
	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	TExcludedMethods extends string = never,
> extends QueryPromise<SurrealDBQueryResultKind<TQueryResult, never>> implements SQLWrapper {
	static override readonly [entityKind]: string = 'SurrealDBUpdate';

	private config: SurrealDBUpdateBuilderConfig;

	constructor(
		table: TTable,
		set: UpdateSet,
		updateMode: 'set' | 'content' | 'merge',
		private session: SurrealDBSession,
		private dialect: SurrealDBDialect,
		withList?: Subquery[],
	) {
		super();
		this.config = { set, table, updateMode, withList };
	}

	where(where: SQL | undefined): SurrealDBUpdateWithout<this, TDynamic, 'where'> {
		this.config.where = where;
		return this as any;
	}

	orderBy(
		builder: (updateTable: TTable) => ValueOrArray<SurrealDBColumn | SQL | SQL.Aliased>,
	): SurrealDBUpdateWithout<this, TDynamic, 'orderBy'>;
	orderBy(...columns: (SurrealDBColumn | SQL | SQL.Aliased)[]): SurrealDBUpdateWithout<this, TDynamic, 'orderBy'>;
	orderBy(
		...columns:
			| [(updateTable: TTable) => ValueOrArray<SurrealDBColumn | SQL | SQL.Aliased>]
			| (SurrealDBColumn | SQL | SQL.Aliased)[]
	): SurrealDBUpdateWithout<this, TDynamic, 'orderBy'> {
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

	limit(limit: number | Placeholder): SurrealDBUpdateWithout<this, TDynamic, 'limit'> {
		this.config.limit = limit;
		return this as any;
	}

	returning(): SurrealDBUpdateWithout<this, TDynamic, 'returning'>;
	returning(mode: SurrealDBReturnMode): SurrealDBUpdateWithout<this, TDynamic, 'returning'>;
	returning(fields: SelectedFields): SurrealDBUpdateWithout<this, TDynamic, 'returning'>;
	returning(modeOrFields?: SurrealDBReturnMode | SelectedFields): SurrealDBUpdateWithout<this, TDynamic, 'returning'> {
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
		return this.dialect.buildUpdateQuery(this.config);
	}

	toSQL(): Query {
		const { typings: _typings, ...rest } = this.dialect.sqlToQuery(this.getSQL());
		return rest;
	}

	prepare(): SurrealDBUpdatePrepare<this> {
		return this.session.prepareQuery(
			this.dialect.sqlToQuery(this.getSQL()),
			this.config.returning,
			undefined,
			undefined,
			undefined,
			{
				type: 'update',
				tables: extractUsedTable(this.config.table),
			},
		) as SurrealDBUpdatePrepare<this>;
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

	$dynamic(): SurrealDBUpdateDynamic<this> {
		return this as any;
	}
}
