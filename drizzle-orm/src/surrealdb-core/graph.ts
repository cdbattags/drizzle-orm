import { SQL, sql } from '~/sql/sql.ts';
import { getTableName } from '~/table.ts';
import type { SurrealDBColumn } from './columns/common.ts';
import type { SurrealDBTable } from './table.ts';

/**
 * Creates an outbound graph traversal expression: `->relation->target.field`
 *
 * @example
 * ```ts
 * const tagsExpr = graphOut(tagged, tag, tag.name);
 * // produces: ->tagged->tag.name
 *
 * db.select({ tags: tagsExpr.as('tags') }).from(post)
 * ```
 */
export function graphOut(
	relation: SurrealDBTable,
	target: SurrealDBTable,
	field?: SurrealDBColumn | SQL,
): SQL {
	const relationName = getTableName(relation);
	const targetName = getTableName(target);

	if (field) {
		const fieldSql = field instanceof SQL
			? field
			: sql.identifier((field as SurrealDBColumn).name);
		return sql.raw(`->${relationName}->${targetName}.${fieldSql instanceof SQL ? '*' : (field as SurrealDBColumn).name}`);
	}

	return sql.raw(`->${relationName}->${targetName}`);
}

/**
 * Creates an inbound graph traversal expression: `<-relation<-source.field`
 *
 * @example
 * ```ts
 * const authorsExpr = graphIn(authoredBy, author, author.name);
 * // produces: <-authored_by<-author.name
 *
 * db.select({ authors: authorsExpr.as('authors') }).from(post)
 * ```
 */
export function graphIn(
	relation: SurrealDBTable,
	source: SurrealDBTable,
	field?: SurrealDBColumn | SQL,
): SQL {
	const relationName = getTableName(relation);
	const sourceName = getTableName(source);

	if (field) {
		const fieldSql = field instanceof SQL
			? field
			: sql.identifier((field as SurrealDBColumn).name);
		return sql.raw(`<-${relationName}<-${sourceName}.${fieldSql instanceof SQL ? '*' : (field as SurrealDBColumn).name}`);
	}

	return sql.raw(`<-${relationName}<-${sourceName}`);
}

/**
 * Creates a multi-hop graph traversal expression: `->rel1->intermediate->rel2->target.field`
 *
 * @example
 * ```ts
 * const expr = graphPath('->authored_by->author->works_at->company.name');
 * ```
 */
export function graphPath(path: string): SQL {
	return sql.raw(path);
}
