import type { ColumnBuilderBaseConfig, ColumnBuilderRuntimeConfig, MakeColumnConfig } from '~/column-builder.ts';
import type { ColumnBaseConfig } from '~/column.ts';
import { entityKind } from '~/entity.ts';
import type { AnySurrealDBTable } from '~/surrealdb-core/table.ts';
import { SurrealDBColumn, SurrealDBColumnBuilder } from './common.ts';

export type NestedObjectShape = Record<string, { type: 'string' | 'int' | 'float' | 'bool' | 'datetime' | 'object' | 'array' }>;

type InferNestedType<T extends string> =
	T extends 'string' ? string
	: T extends 'int' | 'float' ? number
	: T extends 'bool' ? boolean
	: T extends 'datetime' ? Date
	: unknown;

type InferNestedShape<TShape extends NestedObjectShape> = {
	[K in keyof TShape]: InferNestedType<TShape[K]['type']>;
};

export type SurrealDBNestedObjectArrayBuilderInitial<TName extends string, TShape extends NestedObjectShape> =
	SurrealDBNestedObjectArrayBuilder<{
		name: TName;
		dataType: 'json';
		columnType: 'SurrealDBNestedObjectArray';
		data: InferNestedShape<TShape>[];
		driverParam: string;
		enumValues: undefined;
		generated: undefined;
	}, TShape>;

export class SurrealDBNestedObjectArrayBuilder<
	T extends ColumnBuilderBaseConfig<'json', 'SurrealDBNestedObjectArray'>,
	TShape extends NestedObjectShape = NestedObjectShape,
> extends SurrealDBColumnBuilder<T, { shape: TShape }> {
	static override readonly [entityKind]: string = 'SurrealDBNestedObjectArrayBuilder';

	constructor(name: T['name'], shape: TShape) {
		super(name, 'json', 'SurrealDBNestedObjectArray');
		(this.config as any).shape = shape;
	}

	/** @internal */
	override build<TTableName extends string>(
		table: AnySurrealDBTable<{ name: TTableName }>,
	): SurrealDBNestedObjectArray<MakeColumnConfig<T, TTableName>, TShape> {
		return new SurrealDBNestedObjectArray<MakeColumnConfig<T, TTableName>, TShape>(
			table,
			this.config as ColumnBuilderRuntimeConfig<any, any>,
		);
	}
}

export class SurrealDBNestedObjectArray<
	T extends ColumnBaseConfig<'json', 'SurrealDBNestedObjectArray'>,
	TShape extends NestedObjectShape = NestedObjectShape,
> extends SurrealDBColumn<T, { shape: TShape }> {
	static override readonly [entityKind]: string = 'SurrealDBNestedObjectArray';

	readonly shape: TShape;

	constructor(table: any, config: ColumnBuilderRuntimeConfig<any, any>) {
		super(table, config);
		this.shape = (config as any).shape;
	}

	getSQLType(): string {
		return 'array<object>';
	}
}

export function surrealObjectArray<TName extends string, TShape extends NestedObjectShape>(
	name: TName,
	shape: TShape,
): SurrealDBNestedObjectArrayBuilderInitial<TName, TShape> {
	return new SurrealDBNestedObjectArrayBuilder(name, shape) as any;
}
