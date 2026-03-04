import type { BuildColumns, BuildExtraConfigColumns } from '~/column-builder.ts';
import { entityKind } from '~/entity.ts';
import { Table } from '~/table.ts';
import { getSurrealDBColumnBuilders, type SurrealDBColumnBuilders } from './columns/all.ts';
import type { SurrealDBColumn, SurrealDBColumnBuilder, SurrealDBColumnBuilderBase } from './columns/common.ts';
import type { SurrealDBTableExtraConfig, SurrealDBTableExtraConfigValue, TableConfig } from './table.ts';
import { SurrealDBTable } from './table.ts';

export interface SurrealDBRelationConfig {
	from: SurrealDBTable[];
	to: SurrealDBTable[];
}

export const RelationMetadata = Symbol.for('drizzle:SurrealDBRelationMetadata');

export class SurrealDBRelationTable<T extends TableConfig = TableConfig> extends SurrealDBTable<T> {
	static override readonly [entityKind]: string = 'SurrealDBRelationTable';

	/** @internal */
	[RelationMetadata]!: SurrealDBRelationConfig;
}

export type SurrealDBRelationTableWithColumns<T extends TableConfig> =
	& SurrealDBRelationTable<T>
	& {
		[Key in keyof T['columns']]: T['columns'][Key];
	};

export function surrealdbRelation<
	TTableName extends string,
	TColumnsMap extends Record<string, SurrealDBColumnBuilderBase>,
>(
	name: TTableName,
	columns: TColumnsMap | ((columnTypes: SurrealDBColumnBuilders) => TColumnsMap),
	relationConfig: SurrealDBRelationConfig,
	extraConfig?: (
		self: BuildColumns<TTableName, TColumnsMap, 'surrealdb'>,
	) => SurrealDBTableExtraConfigValue[],
): SurrealDBRelationTableWithColumns<{
	name: TTableName;
	schema: undefined;
	columns: BuildColumns<TTableName, TColumnsMap, 'surrealdb'>;
	dialect: 'surrealdb';
}> {
	const rawTable = new SurrealDBRelationTable<{
		name: TTableName;
		schema: undefined;
		columns: BuildColumns<TTableName, TColumnsMap, 'surrealdb'>;
		dialect: 'surrealdb';
	}>(name, undefined, name);

	const parsedColumns: TColumnsMap = typeof columns === 'function' ? columns(getSurrealDBColumnBuilders()) : columns;

	const builtColumns = Object.fromEntries(
		Object.entries(parsedColumns).map(([name, colBuilderBase]) => {
			const colBuilder = colBuilderBase as SurrealDBColumnBuilder;
			colBuilder.setName(name);
			const column = colBuilder.build(rawTable);
			return [name, column];
		}),
	) as unknown as BuildColumns<TTableName, TColumnsMap, 'surrealdb'>;

	const table = Object.assign(rawTable, builtColumns);

	table[Table.Symbol.Columns] = builtColumns;
	table[Table.Symbol.ExtraConfigColumns] = builtColumns as unknown as BuildExtraConfigColumns<
		TTableName,
		TColumnsMap,
		'surrealdb'
	>;

	table[RelationMetadata] = relationConfig;

	if (extraConfig) {
		table[SurrealDBRelationTable.Symbol.ExtraConfigBuilder] = extraConfig as unknown as (
			self: Record<string, SurrealDBColumn>,
		) => SurrealDBTableExtraConfig;
	}

	return table as any;
}
