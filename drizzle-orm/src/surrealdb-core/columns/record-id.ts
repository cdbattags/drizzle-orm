import type { ColumnBuilderBaseConfig, ColumnBuilderRuntimeConfig, MakeColumnConfig } from '~/column-builder.ts';
import type { ColumnBaseConfig } from '~/column.ts';
import { entityKind } from '~/entity.ts';
import type { AnySurrealDBTable } from '~/surrealdb-core/table.ts';
import { SurrealDBColumn, SurrealDBColumnBuilder } from './common.ts';

export type SurrealDBRecordIdBuilderInitial<TName extends string> = SurrealDBRecordIdBuilder<{
	name: TName;
	dataType: 'string';
	columnType: 'SurrealDBRecordId';
	data: string;
	driverParam: string;
	enumValues: undefined;
	generated: undefined;
}>;

export class SurrealDBRecordIdBuilder<T extends ColumnBuilderBaseConfig<'string', 'SurrealDBRecordId'>>
	extends SurrealDBColumnBuilder<T, { linkedTable?: string }>
{
	static override readonly [entityKind]: string = 'SurrealDBRecordIdBuilder';

	constructor(name: T['name'], linkedTable?: string) {
		super(name, 'string', 'SurrealDBRecordId');
		this.config.linkedTable = linkedTable;
	}

	/** @internal */
	override build<TTableName extends string>(
		table: AnySurrealDBTable<{ name: TTableName }>,
	): SurrealDBRecordId<MakeColumnConfig<T, TTableName>> {
		return new SurrealDBRecordId<MakeColumnConfig<T, TTableName>>(
			table,
			this.config as ColumnBuilderRuntimeConfig<any, any>,
		);
	}
}

export class SurrealDBRecordId<T extends ColumnBaseConfig<'string', 'SurrealDBRecordId'>>
	extends SurrealDBColumn<T, { linkedTable?: string }>
{
	static override readonly [entityKind]: string = 'SurrealDBRecordId';

	readonly linkedTable: string | undefined;

	constructor(table: any, config: ColumnBuilderRuntimeConfig<any, any>) {
		super(table, config);
		this.linkedTable = (config as any).linkedTable;
	}

	getSQLType(): string {
		if (this.linkedTable) {
			return `record<${this.linkedTable}>`;
		}
		return 'record';
	}
}

export function recordId(): SurrealDBRecordIdBuilderInitial<''>;
export function recordId<TName extends string>(name: TName): SurrealDBRecordIdBuilderInitial<TName>;
export function recordId<TName extends string>(name: TName, linkedTable: string): SurrealDBRecordIdBuilderInitial<TName>;
export function recordId(name?: string, linkedTable?: string): any {
	return new SurrealDBRecordIdBuilder(name ?? '', linkedTable);
}
