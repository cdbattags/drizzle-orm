import { entityKind } from '~/entity.ts';
import type { TypedQueryBuilder } from '~/query-builders/query-builder.ts';
import type { ExtractTablesWithRelations, RelationalSchemaConfig, TablesRelationalConfig } from '~/relations.ts';
import { SelectionProxyHandler } from '~/selection-proxy.ts';
import { type ColumnsSelection, type SQL, sql, type SQLWrapper } from '~/sql/sql.ts';
import { WithSubquery } from '~/subquery.ts';
import type { SurrealDBColumn } from './columns/common.ts';
import type { SurrealDBDialect } from './dialect.ts';
import { SurrealDBCountBuilder } from './query-builders/count.ts';
import {
	QueryBuilder,
	SurrealDBDeleteBase,
	SurrealDBInsertBuilder,
	SurrealDBRelateBuilder,
	SurrealDBSelectBuilder,
	SurrealDBUpdateBuilder,
	SurrealDBUpsertBuilder,
} from './query-builders/index.ts';
import type { SelectedFields } from './query-builders/select.types.ts';
import type {
	PreparedQueryHKTBase,
	SurrealDBQueryResultHKT,
	SurrealDBSession,
	SurrealDBTransaction,
	SurrealDBTransactionConfig,
} from './session.ts';
import type { WithBuilder } from './subquery.ts';
import type { SurrealDBTable } from './table.ts';

export class SurrealDBDatabase<
	TQueryResult extends SurrealDBQueryResultHKT,
	TPreparedQueryHKT extends PreparedQueryHKTBase,
	TFullSchema extends Record<string, unknown> = Record<string, never>,
	TSchema extends TablesRelationalConfig = ExtractTablesWithRelations<TFullSchema>,
> {
	static readonly [entityKind]: string = 'SurrealDBDatabase';

	declare readonly _: {
		readonly schema: TSchema | undefined;
		readonly fullSchema: TFullSchema;
		readonly tableNamesMap: Record<string, string>;
	};

	constructor(
		/** @internal */
		readonly dialect: SurrealDBDialect,
		/** @internal */
		readonly session: SurrealDBSession<TQueryResult, PreparedQueryHKTBase, TFullSchema, TSchema>,
		protected readonly schema: RelationalSchemaConfig<TSchema> | undefined,
	) {
		this._ = schema
			? {
				schema: schema.schema,
				fullSchema: schema.fullSchema as TFullSchema,
				tableNamesMap: schema.tableNamesMap,
			}
			: {
				schema: undefined,
				fullSchema: {} as TFullSchema,
				tableNamesMap: {},
			} as any;
	}

	$with: WithBuilder = (alias: string, selection?: ColumnsSelection) => {
		const self = this;
		const as = (
			qb:
				| TypedQueryBuilder<ColumnsSelection | undefined>
				| SQL
				| ((qb: QueryBuilder) => TypedQueryBuilder<ColumnsSelection | undefined> | SQL),
		) => {
			if (typeof qb === 'function') {
				qb = qb(new QueryBuilder(self.dialect));
			}

			return new Proxy(
				new WithSubquery(
					qb.getSQL(),
					selection ?? ('getSelectedFields' in qb ? qb.getSelectedFields() ?? {} : {}) as SelectedFields,
					alias,
					true,
				),
				new SelectionProxyHandler({ alias, sqlAliasedBehavior: 'alias', sqlBehavior: 'error' }),
			);
		};
		return { as };
	};

	$count(
		source: SurrealDBTable | SQL | SQLWrapper,
		filters?: SQL<unknown>,
	) {
		return new SurrealDBCountBuilder({ source, filters, session: this.session });
	}

	with(...queries: WithSubquery[]) {
		const self = this;

		function select(): SurrealDBSelectBuilder<undefined, TPreparedQueryHKT>;
		function select<TSelection extends SelectedFields>(
			fields: TSelection,
		): SurrealDBSelectBuilder<TSelection, TPreparedQueryHKT>;
		function select(fields?: SelectedFields): SurrealDBSelectBuilder<SelectedFields | undefined, TPreparedQueryHKT> {
			return new SurrealDBSelectBuilder({
				fields: fields ?? undefined,
				session: self.session,
				dialect: self.dialect,
				withList: queries,
			});
		}

		function selectDistinct(): SurrealDBSelectBuilder<undefined, TPreparedQueryHKT>;
		function selectDistinct<TSelection extends SelectedFields>(
			fields: TSelection,
		): SurrealDBSelectBuilder<TSelection, TPreparedQueryHKT>;
		function selectDistinct(
			fields?: SelectedFields,
		): SurrealDBSelectBuilder<SelectedFields | undefined, TPreparedQueryHKT> {
			return new SurrealDBSelectBuilder({
				fields: fields ?? undefined,
				session: self.session,
				dialect: self.dialect,
				withList: queries,
				distinct: true,
			});
		}

		function update<TTable extends SurrealDBTable>(
			table: TTable,
		): SurrealDBUpdateBuilder<TTable, TQueryResult, TPreparedQueryHKT> {
			return new SurrealDBUpdateBuilder(table, self.session, self.dialect, queries);
		}

		function delete_<TTable extends SurrealDBTable>(
			table: TTable,
		): SurrealDBDeleteBase<TTable, TQueryResult, TPreparedQueryHKT> {
			return new SurrealDBDeleteBase(table, self.session, self.dialect, queries);
		}

		return { select, selectDistinct, update, delete: delete_ };
	}

	select(): SurrealDBSelectBuilder<undefined, TPreparedQueryHKT>;
	select<TSelection extends SelectedFields>(
		fields: TSelection,
	): SurrealDBSelectBuilder<TSelection, TPreparedQueryHKT>;
	select(fields?: SelectedFields): SurrealDBSelectBuilder<SelectedFields | undefined, TPreparedQueryHKT> {
		return new SurrealDBSelectBuilder({ fields: fields ?? undefined, session: this.session, dialect: this.dialect });
	}

	selectDistinct(): SurrealDBSelectBuilder<undefined, TPreparedQueryHKT>;
	selectDistinct<TSelection extends SelectedFields>(
		fields: TSelection,
	): SurrealDBSelectBuilder<TSelection, TPreparedQueryHKT>;
	selectDistinct(fields?: SelectedFields): SurrealDBSelectBuilder<SelectedFields | undefined, TPreparedQueryHKT> {
		return new SurrealDBSelectBuilder({
			fields: fields ?? undefined,
			session: this.session,
			dialect: this.dialect,
			distinct: true,
		});
	}

	update<TTable extends SurrealDBTable>(
		table: TTable,
	): SurrealDBUpdateBuilder<TTable, TQueryResult, TPreparedQueryHKT> {
		return new SurrealDBUpdateBuilder(table, this.session, this.dialect);
	}

	insert<TTable extends SurrealDBTable>(
		table: TTable,
	): SurrealDBInsertBuilder<TTable, TQueryResult, TPreparedQueryHKT> {
		return new SurrealDBInsertBuilder(table, this.session, this.dialect);
	}

	upsert<TTable extends SurrealDBTable>(
		table: TTable,
	): SurrealDBUpsertBuilder<TTable, TQueryResult, TPreparedQueryHKT> {
		return new SurrealDBUpsertBuilder(table, this.session, this.dialect);
	}

	delete<TTable extends SurrealDBTable>(
		table: TTable,
	): SurrealDBDeleteBase<TTable, TQueryResult, TPreparedQueryHKT> {
		return new SurrealDBDeleteBase(table, this.session, this.dialect);
	}

	relate(
		from: SQL,
		relation: SurrealDBTable,
		to: SQL,
	): SurrealDBRelateBuilder<TQueryResult, TPreparedQueryHKT> {
		return new SurrealDBRelateBuilder(from, relation, to, this.session, this.dialect);
	}

	liveSelect(): never {
		throw new Error(
			'LIVE SELECT is not yet implemented in the SurrealDB Drizzle dialect. '
			+ 'This API surface is reserved for future use.',
		);
	}

	execute<T extends Record<string, unknown> = Record<string, unknown>>(query: SQL): Promise<T[]> {
		return this.session.all(query);
	}

	async transaction<T>(
		transaction: (tx: SurrealDBTransaction<TQueryResult, TPreparedQueryHKT, TFullSchema, TSchema>) => Promise<T>,
		config?: SurrealDBTransactionConfig,
	): Promise<T> {
		return this.session.transaction(transaction as any, config);
	}
}
