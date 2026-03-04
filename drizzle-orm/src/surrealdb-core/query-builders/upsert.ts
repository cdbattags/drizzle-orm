import { entityKind, is } from '~/entity.ts';
import { QueryPromise } from '~/query-promise.ts';
import type { RunnableQuery } from '~/runnable-query.ts';
import type { SurrealDBDialect } from '~/surrealdb-core/dialect.ts';
import type { SurrealDBReturnMode } from '~/surrealdb-core/dialect.ts';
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
import type { Placeholder, Query, SQLWrapper } from '~/sql/sql.ts';
import { Param, SQL } from '~/sql/sql.ts';
import { Table } from '~/table.ts';
import { mapUpdateSet, orderSelectedFields } from '~/utils.ts';
import type { SurrealDBColumn } from '../columns/common.ts';
import { extractUsedTable } from '../utils.ts';
import type { SelectedFields, SelectedFieldsOrdered } from './select.types.ts';

export interface SurrealDBUpsertConfig<TTable extends SurrealDBTable = SurrealDBTable> {
	table: TTable;
	values: Record<string, Param | SQL>[];
	where?: SQL;
	returning?: SelectedFieldsOrdered;
	returnMode?: SurrealDBReturnMode;
}

export type SurrealDBUpsertValue<TTable extends SurrealDBTable> =
	& {
		[Key in keyof TTable['$inferInsert']]: TTable['$inferInsert'][Key] | SQL | Placeholder;
	}
	& {};

export class SurrealDBUpsertBuilder<
	TTable extends SurrealDBTable,
	TQueryResult extends SurrealDBQueryResultHKT,
	TPreparedQueryHKT extends PreparedQueryHKTBase,
> {
	static readonly [entityKind]: string = 'SurrealDBUpsertBuilder';

	constructor(
		private table: TTable,
		private session: SurrealDBSession,
		private dialect: SurrealDBDialect,
	) {}

	values(value: SurrealDBUpsertValue<TTable>): SurrealDBUpsertBase<TTable, TQueryResult, TPreparedQueryHKT>;
	values(values: SurrealDBUpsertValue<TTable>[]): SurrealDBUpsertBase<TTable, TQueryResult, TPreparedQueryHKT>;
	values(
		values: SurrealDBUpsertValue<TTable> | SurrealDBUpsertValue<TTable>[],
	): SurrealDBUpsertBase<TTable, TQueryResult, TPreparedQueryHKT> {
		values = Array.isArray(values) ? values : [values];
		if (values.length === 0) {
			throw new Error('values() must be called with at least one value');
		}
		const mappedValues = values.map((entry) => {
			const result: Record<string, Param | SQL> = {};
			const cols = this.table[Table.Symbol.Columns];
			for (const colKey of Object.keys(entry)) {
				const colValue = entry[colKey as keyof typeof entry];
				result[colKey] = is(colValue, SQL) ? colValue : new Param(colValue, cols[colKey]);
			}
			return result;
		});

		return new SurrealDBUpsertBase(this.table, mappedValues, this.session, this.dialect);
	}
}

export type SurrealDBUpsertWithout<
	T extends AnySurrealDBUpsert,
	TDynamic extends boolean,
	K extends keyof T & string,
> = TDynamic extends true ? T
	: Omit<
		SurrealDBUpsertBase<
			T['_']['table'],
			T['_']['queryResult'],
			T['_']['preparedQueryHKT'],
			T['_']['returning'],
			TDynamic,
			T['_']['excludedMethods'] | K
		>,
		T['_']['excludedMethods'] | K
	>;

export type SurrealDBUpsertDynamic<T extends AnySurrealDBUpsert> = SurrealDBUpsertType<
	T['_']['table'],
	T['_']['queryResult'],
	T['_']['preparedQueryHKT'],
	T['_']['returning']
>;

export type SurrealDBUpsertPrepare<
	T extends AnySurrealDBUpsert,
	TReturning extends Record<string, unknown> | undefined = undefined,
> = PreparedQueryKind<
	T['_']['preparedQueryHKT'],
	SurrealDBPreparedQueryConfig & {
		execute: TReturning extends undefined ? SurrealDBQueryResultKind<T['_']['queryResult'], never> : TReturning[];
		iterator: never;
	},
	true
>;

export type SurrealDBUpsertType<
	TTable extends SurrealDBTable = SurrealDBTable,
	TQueryResult extends SurrealDBQueryResultHKT = AnySurrealDBQueryResultHKT,
	TPreparedQueryHKT extends PreparedQueryHKTBase = PreparedQueryHKTBase,
	TReturning extends Record<string, unknown> | undefined = Record<string, unknown> | undefined,
> = SurrealDBUpsertBase<TTable, TQueryResult, TPreparedQueryHKT, TReturning, true, never>;

export type AnySurrealDBUpsert = SurrealDBUpsertBase<any, any, any, any, any, any>;

export interface SurrealDBUpsertBase<
	TTable extends SurrealDBTable,
	TQueryResult extends SurrealDBQueryResultHKT,
	TPreparedQueryHKT extends PreparedQueryHKTBase,
	TReturning extends Record<string, unknown> | undefined = undefined,
	TDynamic extends boolean = false,
	TExcludedMethods extends string = never,
> extends
	QueryPromise<TReturning extends undefined ? SurrealDBQueryResultKind<TQueryResult, never> : TReturning[]>,
	RunnableQuery<
		TReturning extends undefined ? SurrealDBQueryResultKind<TQueryResult, never> : TReturning[],
		'surrealdb'
	>,
	SQLWrapper
{
	readonly _: {
		readonly dialect: 'surrealdb';
		readonly table: TTable;
		readonly queryResult: TQueryResult;
		readonly preparedQueryHKT: TPreparedQueryHKT;
		readonly dynamic: TDynamic;
		readonly excludedMethods: TExcludedMethods;
		readonly returning: TReturning;
		readonly result: TReturning extends undefined ? SurrealDBQueryResultKind<TQueryResult, never> : TReturning[];
	};
}

export class SurrealDBUpsertBase<
	TTable extends SurrealDBTable,
	TQueryResult extends SurrealDBQueryResultHKT,
	TPreparedQueryHKT extends PreparedQueryHKTBase,
	TReturning extends Record<string, unknown> | undefined = undefined,
	TDynamic extends boolean = false,
	TExcludedMethods extends string = never,
> extends QueryPromise<TReturning extends undefined ? SurrealDBQueryResultKind<TQueryResult, never> : TReturning[]>
	implements
		RunnableQuery<
			TReturning extends undefined ? SurrealDBQueryResultKind<TQueryResult, never> : TReturning[],
			'surrealdb'
		>,
		SQLWrapper
{
	static override readonly [entityKind]: string = 'SurrealDBUpsert';

	declare protected $table: TTable;

	private config: SurrealDBUpsertConfig<TTable>;

	constructor(
		table: TTable,
		values: SurrealDBUpsertConfig['values'],
		private session: SurrealDBSession,
		private dialect: SurrealDBDialect,
	) {
		super();
		this.config = { table, values };
	}

	where(where: SQL | undefined): SurrealDBUpsertWithout<this, TDynamic, 'where'> {
		this.config.where = where;
		return this as any;
	}

	returning(): SurrealDBUpsertWithout<this, TDynamic, 'returning'>;
	returning(mode: SurrealDBReturnMode): SurrealDBUpsertWithout<this, TDynamic, 'returning'>;
	returning(fields: SelectedFields): SurrealDBUpsertWithout<this, TDynamic, 'returning'>;
	returning(modeOrFields?: SurrealDBReturnMode | SelectedFields): SurrealDBUpsertWithout<this, TDynamic, 'returning'> {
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
		return this.dialect.buildUpsertQuery(this.config);
	}

	toSQL(): Query {
		const { typings: _typings, ...rest } = this.dialect.sqlToQuery(this.getSQL());
		return rest;
	}

	prepare(): SurrealDBUpsertPrepare<this, TReturning> {
		return this.session.prepareQuery(
			this.dialect.sqlToQuery(this.getSQL()),
			undefined,
			undefined,
			undefined,
			this.config.returning,
			{
				type: 'insert',
				tables: extractUsedTable(this.config.table),
			},
		) as SurrealDBUpsertPrepare<this, TReturning>;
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

	$dynamic(): SurrealDBUpsertDynamic<this> {
		return this as any;
	}
}
