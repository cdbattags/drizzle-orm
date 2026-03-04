import { describe, expect, it } from 'vitest';
import { asc, desc, eq, gt, and, or, sql } from '~/sql';
import { drizzle } from '~/surrealdb';
import {
	bool,
	datetime,
	graphIn,
	graphOut,
	graphPath,
	int,
	recordId,
	string,
	surrealdbRelation,
	surrealdbTable,
	surrealObjectArray,
} from '~/surrealdb-core';

const users = surrealdbTable('users', {
	id: recordId('id', 'users'),
	name: string('name'),
	email: string('email'),
	age: int('age'),
	active: bool('active'),
	createdAt: datetime('created_at'),
});

const posts = surrealdbTable('posts', {
	id: recordId('id', 'posts'),
	title: string('title'),
	content: string('content'),
	authorId: recordId('author_id', 'users'),
});

const tags = surrealdbTable('tags', {
	id: recordId('id', 'tags'),
	label: string('label'),
});

const tagged = surrealdbRelation('tagged', {
	id: recordId('id'),
	createdAt: datetime('created_at'),
}, { from: [posts], to: [tags] });

const db = drizzle.mock();

// ---------------------------------------------------------------------------
// SELECT
// ---------------------------------------------------------------------------
describe('SurrealDB SELECT SQL generation', () => {
	it('basic select all columns', () => {
		const query = db.select().from(users);
		expect(query.toSQL().sql).toEqual(
			'select `id`, `name`, `email`, `age`, `active`, `created_at` from `users`',
		);
	});

	it('select specific fields', () => {
		const query = db.select({ name: users.name, email: users.email }).from(users);
		expect(query.toSQL().sql).toEqual(
			'select `name`, `email` from `users`',
		);
	});

	it('select with where clause', () => {
		const query = db.select().from(users).where(eq(users.name, 'Alice'));
		const result = query.toSQL();
		expect(result.sql).toEqual(
			'select `id`, `name`, `email`, `age`, `active`, `created_at` from `users` where `users`.`name` = $_1',
		);
		expect(result.params).toEqual(['Alice']);
	});

	it('select with compound where (AND)', () => {
		const query = db.select().from(users).where(and(eq(users.active, true), gt(users.age, 18)));
		const result = query.toSQL();
		expect(result.sql).toEqual(
			'select `id`, `name`, `email`, `age`, `active`, `created_at` from `users` where (`users`.`active` = $_1 and `users`.`age` > $_2)',
		);
		expect(result.params).toEqual([true, 18]);
	});

	it('select with compound where (OR)', () => {
		const query = db.select().from(users).where(or(eq(users.name, 'Alice'), eq(users.name, 'Bob')));
		const result = query.toSQL();
		expect(result.sql).toEqual(
			'select `id`, `name`, `email`, `age`, `active`, `created_at` from `users` where (`users`.`name` = $_1 or `users`.`name` = $_2)',
		);
		expect(result.params).toEqual(['Alice', 'Bob']);
	});

	it('select with order by asc', () => {
		const query = db.select().from(users).orderBy(asc(users.name));
		expect(query.toSQL().sql).toEqual(
			'select `id`, `name`, `email`, `age`, `active`, `created_at` from `users` order by `users`.`name` asc',
		);
	});

	it('select with order by desc', () => {
		const query = db.select().from(users).orderBy(desc(users.createdAt));
		expect(query.toSQL().sql).toEqual(
			'select `id`, `name`, `email`, `age`, `active`, `created_at` from `users` order by `users`.`created_at` desc',
		);
	});

	it('select with limit', () => {
		const query = db.select().from(users).limit(10);
		expect(query.toSQL().sql).toEqual(
			'select `id`, `name`, `email`, `age`, `active`, `created_at` from `users` limit $_1',
		);
	});

	it('select with offset (SurrealDB uses START)', () => {
		const query = db.select().from(users).offset(5);
		expect(query.toSQL().sql).toEqual(
			'select `id`, `name`, `email`, `age`, `active`, `created_at` from `users` start $_1',
		);
	});

	it('select with limit and offset', () => {
		const query = db.select().from(users).limit(10).offset(20);
		expect(query.toSQL().sql).toEqual(
			'select `id`, `name`, `email`, `age`, `active`, `created_at` from `users` limit $_1 start $_2',
		);
	});

	it('select distinct', () => {
		const query = db.selectDistinct().from(users);
		expect(query.toSQL().sql).toEqual(
			'select distinct `id`, `name`, `email`, `age`, `active`, `created_at` from `users`',
		);
	});

	it('select from ONLY (single record)', () => {
		const query = db.select().from(users).only();
		expect(query.toSQL().sql).toEqual(
			'select `id`, `name`, `email`, `age`, `active`, `created_at` from only `users`',
		);
	});

	it('select with inner join', () => {
		const query = db.select({
			userName: users.name,
			postTitle: posts.title,
		}).from(users).innerJoin(posts, eq(posts.authorId, users.id));

		const result = query.toSQL().sql;
		expect(result).toContain('`users`.`name`');
		expect(result).toContain('`posts`.`title`');
		expect(result).toContain('inner join `posts` on `posts`.`author_id` = `users`.`id`');
	});

	it('select with left join', () => {
		const query = db.select({
			userName: users.name,
			postTitle: posts.title,
		}).from(users).leftJoin(posts, eq(posts.authorId, users.id));

		const result = query.toSQL().sql;
		expect(result).toContain('`users`.`name`');
		expect(result).toContain('`posts`.`title`');
		expect(result).toContain('left join `posts` on `posts`.`author_id` = `users`.`id`');
	});

	it('select with group by (single table omits table prefix in selection)', () => {
		const query = db.select({
			name: users.name,
			count: sql<number>`count(*)`.as('count'),
		}).from(users).groupBy(users.name);

		expect(query.toSQL().sql).toEqual(
			'select `name`, count(*) as `count` from `users` group by `users`.`name`',
		);
	});

	it('select with having', () => {
		const query = db.select({
			name: users.name,
			count: sql<number>`count(*)`.as('count'),
		}).from(users).groupBy(users.name).having(gt(sql`count(*)`, 5));

		const result = query.toSQL();
		expect(result.sql).toEqual(
			'select `name`, count(*) as `count` from `users` group by `users`.`name` having count(*) > $_1',
		);
		expect(result.params).toEqual([5]);
	});

	it('select with raw SQL expression', () => {
		const query = db.select({
			fullName: sql`string::concat(${users.name}, ' (', ${users.email}, ')')`.as('full_name'),
		}).from(users);

		expect(query.toSQL().sql).toContain('string::concat(');
	});

	it('union', () => {
		const q1 = db.select({ name: users.name }).from(users);
		const q2 = db.select({ name: posts.title }).from(posts);
		const query = q1.union(q2);
		const result = query.toSQL().sql;
		expect(result).toContain('union');
		expect(result).not.toContain('union all');
		expect(result).toContain('select `name` from `users`');
		expect(result).toContain('select `title` from `posts`');
	});

	it('union all', () => {
		const q1 = db.select({ name: users.name }).from(users);
		const q2 = db.select({ name: posts.title }).from(posts);
		const query = q1.unionAll(q2);
		const result = query.toSQL().sql;
		expect(result).toContain('union all');
	});

	it('intersect', () => {
		const q1 = db.select({ name: users.name }).from(users);
		const q2 = db.select({ name: posts.title }).from(posts);
		const query = q1.intersect(q2);
		expect(query.toSQL().sql).toContain('intersect');
	});

	it('except', () => {
		const q1 = db.select({ name: users.name }).from(users);
		const q2 = db.select({ name: posts.title }).from(posts);
		const query = q1.except(q2);
		expect(query.toSQL().sql).toContain('except');
	});

	it('union with limit and order by on combined result', () => {
		const q1 = db.select({ name: users.name }).from(users);
		const q2 = db.select({ name: posts.title }).from(posts);
		const query = q1.union(q2).orderBy(asc(users.name)).limit(10);
		const result = query.toSQL().sql;
		expect(result).toContain('union');
		expect(result).toContain('order by');
		expect(result).toContain('limit');
	});
});

// ---------------------------------------------------------------------------
// INSERT
// ---------------------------------------------------------------------------
describe('SurrealDB INSERT SQL generation', () => {
	it('basic insert', () => {
		const query = db.insert(users).values({
			id: 'users:alice',
			name: 'Alice',
			email: 'alice@example.com',
			age: 30,
			active: true,
			createdAt: new Date('2024-01-01T00:00:00Z'),
		});

		const result = query.toSQL();
		expect(result.sql).toEqual(
			'insert into `users` (`id`, `name`, `email`, `age`, `active`, `created_at`) values ($_1, $_2, $_3, $_4, $_5, $_6)',
		);
		expect(result.params).toEqual([
			'users:alice', 'Alice', 'alice@example.com', 30, true, '2024-01-01T00:00:00.000Z',
		]);
	});

	it('insert multiple rows', () => {
		const query = db.insert(users).values([
			{ id: 'users:alice', name: 'Alice', email: 'a@b.com', age: 25, active: true, createdAt: new Date('2024-01-01') },
			{ id: 'users:bob', name: 'Bob', email: 'b@b.com', age: 35, active: false, createdAt: new Date('2024-01-02') },
		]);

		const result = query.toSQL();
		expect(result.sql).toContain('values ($_1, $_2, $_3, $_4, $_5, $_6), ($_7, $_8, $_9, $_10, $_11, $_12)');
	});

	it('insert with RETURN NONE', () => {
		const query = db.insert(users).values({
			id: 'users:alice', name: 'Alice', email: 'a@b.com', age: 25, active: true, createdAt: new Date('2024-01-01'),
		}).returning('none');

		expect(query.toSQL().sql).toMatch(/return none$/);
	});

	it('insert with RETURN BEFORE', () => {
		const query = db.insert(users).values({
			id: 'users:alice', name: 'Alice', email: 'a@b.com', age: 25, active: true, createdAt: new Date('2024-01-01'),
		}).returning('before');

		expect(query.toSQL().sql).toMatch(/return before$/);
	});

	it('insert with RETURN AFTER (explicit)', () => {
		const query = db.insert(users).values({
			id: 'users:alice', name: 'Alice', email: 'a@b.com', age: 25, active: true, createdAt: new Date('2024-01-01'),
		}).returning('after');

		expect(query.toSQL().sql).toMatch(/return after$/);
	});

	it('insert with RETURN AFTER (default, no args)', () => {
		const query = db.insert(users).values({
			id: 'users:alice', name: 'Alice', email: 'a@b.com', age: 25, active: true, createdAt: new Date('2024-01-01'),
		}).returning();

		expect(query.toSQL().sql).toMatch(/return after$/);
	});

	it('insert with RETURN DIFF', () => {
		const query = db.insert(users).values({
			id: 'users:alice', name: 'Alice', email: 'a@b.com', age: 25, active: true, createdAt: new Date('2024-01-01'),
		}).returning('diff');

		expect(query.toSQL().sql).toMatch(/return diff$/);
	});

	it('insert with RETURN specific fields', () => {
		const query = db.insert(users).values({
			id: 'users:alice', name: 'Alice', email: 'a@b.com', age: 25, active: true, createdAt: new Date('2024-01-01'),
		}).returning({ name: users.name, email: users.email });

		expect(query.toSQL().sql).toMatch(/return `name`, `email`$/);
	});
});

// ---------------------------------------------------------------------------
// UPDATE
// ---------------------------------------------------------------------------
describe('SurrealDB UPDATE SQL generation', () => {
	it('update with SET mode', () => {
		const query = db.update(users).set({ name: 'Bob', age: 31 }).where(eq(users.id, 'users:bob'));
		const result = query.toSQL();
		expect(result.sql).toEqual(
			'update `users` set `name` = $_1, `age` = $_2 where `users`.`id` = $_3',
		);
		expect(result.params).toEqual(['Bob', 31, 'users:bob']);
	});

	it('update with CONTENT mode', () => {
		const query = db.update(users).content({ name: 'Bob', age: 31 }).where(eq(users.id, 'users:bob'));
		const result = query.toSQL();
		expect(result.sql).toContain('update `users` content {');
		expect(result.sql).toContain('`name`:');
		expect(result.sql).toContain('`age`:');
	});

	it('update with MERGE mode', () => {
		const query = db.update(users).merge({ active: false }).where(eq(users.id, 'users:bob'));
		const result = query.toSQL();
		expect(result.sql).toContain('update `users` merge {');
		expect(result.sql).toContain('`active`:');
	});

	it('update with RETURN NONE', () => {
		const query = db.update(users).set({ name: 'Bob' }).returning('none');
		expect(query.toSQL().sql).toMatch(/return none$/);
	});

	it('update with RETURN BEFORE', () => {
		const query = db.update(users).set({ name: 'Bob' }).returning('before');
		expect(query.toSQL().sql).toMatch(/return before$/);
	});

	it('update with RETURN AFTER', () => {
		const query = db.update(users).set({ name: 'Bob' }).returning('after');
		expect(query.toSQL().sql).toMatch(/return after$/);
	});

	it('update with RETURN DIFF', () => {
		const query = db.update(users).set({ name: 'Bob' }).returning('diff');
		expect(query.toSQL().sql).toMatch(/return diff$/);
	});

	it('update with RETURN specific fields', () => {
		const query = db.update(users).set({ name: 'Bob' }).returning({ name: users.name });
		expect(query.toSQL().sql).toMatch(/return `name`$/);
	});

	it('update with limit', () => {
		const query = db.update(users).set({ active: false }).limit(10);
		expect(query.toSQL().sql).toContain('limit');
	});

	it('update with order by', () => {
		const query = db.update(users).set({ active: false }).orderBy(asc(users.createdAt));
		expect(query.toSQL().sql).toContain('order by');
	});
});

// ---------------------------------------------------------------------------
// DELETE
// ---------------------------------------------------------------------------
describe('SurrealDB DELETE SQL generation', () => {
	it('basic delete', () => {
		const query = db.delete(users).where(eq(users.id, 'users:alice'));
		const result = query.toSQL();
		expect(result.sql).toEqual('delete from `users` where `users`.`id` = $_1');
		expect(result.params).toEqual(['users:alice']);
	});

	it('delete all', () => {
		const query = db.delete(users);
		expect(query.toSQL().sql).toEqual('delete from `users`');
	});

	it('delete with RETURN NONE', () => {
		const query = db.delete(users).where(eq(users.id, 'users:alice')).returning('none');
		expect(query.toSQL().sql).toMatch(/return none$/);
	});

	it('delete with RETURN BEFORE', () => {
		const query = db.delete(users).where(eq(users.id, 'users:alice')).returning('before');
		expect(query.toSQL().sql).toMatch(/return before$/);
	});

	it('delete with RETURN AFTER', () => {
		const query = db.delete(users).where(eq(users.id, 'users:alice')).returning('after');
		expect(query.toSQL().sql).toMatch(/return after$/);
	});

	it('delete with RETURN DIFF', () => {
		const query = db.delete(users).where(eq(users.id, 'users:alice')).returning('diff');
		expect(query.toSQL().sql).toMatch(/return diff$/);
	});

	it('delete with RETURN specific fields', () => {
		const query = db.delete(users).where(eq(users.id, 'users:alice')).returning({ name: users.name });
		expect(query.toSQL().sql).toMatch(/return `name`$/);
	});

	it('delete with limit', () => {
		const query = db.delete(users).limit(5);
		expect(query.toSQL().sql).toContain('limit');
	});

	it('delete with order by', () => {
		const query = db.delete(users).orderBy(desc(users.createdAt));
		expect(query.toSQL().sql).toContain('order by');
	});
});

// ---------------------------------------------------------------------------
// UPSERT
// ---------------------------------------------------------------------------
describe('SurrealDB UPSERT SQL generation', () => {
	it('basic upsert', () => {
		const query = db.upsert(users).values({
			id: 'users:alice',
			name: 'Alice',
			email: 'alice@example.com',
			age: 30,
			active: true,
			createdAt: new Date('2024-01-01T00:00:00Z'),
		});

		const result = query.toSQL();
		expect(result.sql).toEqual(
			'upsert into `users` (`id`, `name`, `email`, `age`, `active`, `created_at`) values ($_1, $_2, $_3, $_4, $_5, $_6)',
		);
	});

	it('upsert with RETURN AFTER', () => {
		const query = db.upsert(users).values({
			id: 'users:alice', name: 'Alice', email: 'a@b.com', age: 30, active: true, createdAt: new Date('2024-01-01'),
		}).returning('after');

		expect(query.toSQL().sql).toMatch(/return after$/);
	});

	it('upsert with RETURN NONE', () => {
		const query = db.upsert(users).values({
			id: 'users:alice', name: 'Alice', email: 'a@b.com', age: 30, active: true, createdAt: new Date('2024-01-01'),
		}).returning('none');

		expect(query.toSQL().sql).toMatch(/return none$/);
	});

	it('upsert with RETURN DIFF', () => {
		const query = db.upsert(users).values({
			id: 'users:alice', name: 'Alice', email: 'a@b.com', age: 30, active: true, createdAt: new Date('2024-01-01'),
		}).returning('diff');

		expect(query.toSQL().sql).toMatch(/return diff$/);
	});

	it('upsert with where clause', () => {
		const query = db.upsert(users).values({
			id: 'users:alice', name: 'Alice', email: 'a@b.com', age: 30, active: true, createdAt: new Date('2024-01-01'),
		}).where(eq(users.active, true));

		expect(query.toSQL().sql).toContain('where');
	});
});

// ---------------------------------------------------------------------------
// RELATE
// ---------------------------------------------------------------------------
describe('SurrealDB RELATE SQL generation', () => {
	it('basic relate', () => {
		const query = db.relate(
			sql.raw('users:alice'),
			tagged,
			sql.raw('tags:ts'),
		);

		const result = query.toSQL();
		expect(result.sql).toEqual('relate users:alice -> `tagged` -> tags:ts');
	});

	it('relate with content', () => {
		const query = db.relate(
			sql.raw('users:alice'),
			tagged,
			sql.raw('tags:ts'),
		).content({ strength: 0.8 });

		const result = query.toSQL();
		expect(result.sql).toContain('relate users:alice -> `tagged` -> tags:ts content {');
		expect(result.sql).toContain('`strength`:');
	});

	it('relate with RETURN AFTER', () => {
		const query = db.relate(
			sql.raw('users:alice'),
			tagged,
			sql.raw('tags:ts'),
		).returning('after');

		expect(query.toSQL().sql).toMatch(/return after$/);
	});

	it('relate with RETURN NONE', () => {
		const query = db.relate(
			sql.raw('users:alice'),
			tagged,
			sql.raw('tags:ts'),
		).returning('none');

		expect(query.toSQL().sql).toMatch(/return none$/);
	});

	it('relate with content and return', () => {
		const query = db.relate(
			sql.raw('users:alice'),
			tagged,
			sql.raw('tags:ts'),
		).content({ strength: 0.8 }).returning('diff');

		const result = query.toSQL();
		expect(result.sql).toContain('content {');
		expect(result.sql).toMatch(/return diff$/);
	});
});

// ---------------------------------------------------------------------------
// GRAPH HELPERS
// ---------------------------------------------------------------------------
describe('SurrealDB graph traversal helpers', () => {
	it('graphOut without field', () => {
		const expr = graphOut(tagged, tags);
		const dialect = db.dialect;
		const result = dialect.sqlToQuery(expr);
		expect(result.sql).toEqual('->tagged->tags');
	});

	it('graphOut with field', () => {
		const expr = graphOut(tagged, tags, tags.label);
		const dialect = db.dialect;
		const result = dialect.sqlToQuery(expr);
		expect(result.sql).toEqual('->tagged->tags.label');
	});

	it('graphIn without field', () => {
		const expr = graphIn(tagged, posts);
		const dialect = db.dialect;
		const result = dialect.sqlToQuery(expr);
		expect(result.sql).toEqual('<-tagged<-posts');
	});

	it('graphIn with field', () => {
		const expr = graphIn(tagged, posts, posts.title);
		const dialect = db.dialect;
		const result = dialect.sqlToQuery(expr);
		expect(result.sql).toEqual('<-tagged<-posts.title');
	});

	it('graphPath raw expression', () => {
		const expr = graphPath('->authored->post->tagged->tag.name');
		const dialect = db.dialect;
		const result = dialect.sqlToQuery(expr);
		expect(result.sql).toEqual('->authored->post->tagged->tag.name');
	});

	it('graphOut used in select', () => {
		const tagsExpr = graphOut(tagged, tags, tags.label);
		const query = db.select({
			title: posts.title,
			tags: tagsExpr.as('tags'),
		}).from(posts);

		const result = query.toSQL();
		expect(result.sql).toContain('->tagged->tags.label as `tags`');
	});
});

// ---------------------------------------------------------------------------
// COLUMN TYPES
// ---------------------------------------------------------------------------
describe('SurrealDB column type SQL', () => {
	it('recordId() produces "record" SQL type', () => {
		const table = surrealdbTable('test', {
			id: recordId('id'),
		});
		const idCol = table.id;
		expect(idCol.getSQLType()).toEqual('record');
	});

	it('recordId() with linked table produces "record<table>" SQL type', () => {
		const table = surrealdbTable('test', {
			id: recordId('id', 'users'),
		});
		const idCol = table.id;
		expect(idCol.getSQLType()).toEqual('record<users>');
	});

	it('string() produces "string" SQL type', () => {
		expect(users.name.getSQLType()).toEqual('string');
	});

	it('int() produces "int" SQL type', () => {
		expect(users.age.getSQLType()).toEqual('int');
	});

	it('bool() produces "bool" SQL type', () => {
		expect(users.active.getSQLType()).toEqual('bool');
	});

	it('datetime() produces "datetime" SQL type', () => {
		expect(users.createdAt.getSQLType()).toEqual('datetime');
	});

	it('surrealObjectArray() produces "array<object>" SQL type', () => {
		const table = surrealdbTable('test', {
			id: recordId('id'),
			items: surrealObjectArray('items', {
				name: { type: 'string' },
				count: { type: 'int' },
			}),
		});
		expect(table.items.getSQLType()).toEqual('array<object>');
	});
});

// ---------------------------------------------------------------------------
// DIALECT INTERNALS
// ---------------------------------------------------------------------------
describe('SurrealDB dialect escaping', () => {
	const dialect = db.dialect;

	it('escapes names with backticks', () => {
		expect(dialect.escapeName('users')).toEqual('`users`');
	});

	it('escapes params with $_N format', () => {
		expect(dialect.escapeParam(0)).toEqual('$_1');
		expect(dialect.escapeParam(1)).toEqual('$_2');
		expect(dialect.escapeParam(9)).toEqual('$_10');
	});

	it('escapes strings with single quotes', () => {
		expect(dialect.escapeString('hello')).toEqual("'hello'");
	});

	it('escapes single quotes in strings', () => {
		expect(dialect.escapeString("it's")).toEqual("'it\\'s'");
	});
});

// ---------------------------------------------------------------------------
// RELATION TABLE
// ---------------------------------------------------------------------------
describe('SurrealDB relation table', () => {
	it('surrealdbRelation creates a table that works in queries', () => {
		const query = db.select().from(tagged);
		const result = query.toSQL();
		expect(result.sql).toEqual(
			'select `id`, `created_at` from `tagged`',
		);
	});

	it('can insert into relation table', () => {
		const query = db.insert(tagged).values({
			id: 'tagged:1',
			createdAt: new Date('2024-06-01'),
		});

		const result = query.toSQL();
		expect(result.sql).toEqual(
			'insert into `tagged` (`id`, `created_at`) values ($_1, $_2)',
		);
	});
});

// ---------------------------------------------------------------------------
// COMBINED / COMPLEX QUERIES
// ---------------------------------------------------------------------------
describe('SurrealDB complex query patterns', () => {
	it('select with where + order + limit + offset', () => {
		const query = db.select()
			.from(users)
			.where(eq(users.active, true))
			.orderBy(desc(users.createdAt))
			.limit(20)
			.offset(40);

		const result = query.toSQL();
		expect(result.sql).toEqual(
			'select `id`, `name`, `email`, `age`, `active`, `created_at` from `users` where `users`.`active` = $_1 order by `users`.`created_at` desc limit $_2 start $_3',
		);
		expect(result.params).toEqual([true, 20, 40]);
	});

	it('select ONLY with where', () => {
		const query = db.select()
			.from(users)
			.only()
			.where(eq(users.id, 'users:alice'));

		const result = query.toSQL();
		expect(result.sql).toContain('from only `users`');
		expect(result.sql).toContain('where');
	});

	it('update content with where and return', () => {
		const query = db.update(users)
			.content({ name: 'Charlie', age: 40, email: 'c@d.com', active: true, createdAt: new Date('2024-01-01') })
			.where(eq(users.id, 'users:charlie'))
			.returning('before');

		const result = query.toSQL();
		expect(result.sql).toContain('content {');
		expect(result.sql).toContain('where');
		expect(result.sql).toMatch(/return before$/);
	});

	it('delete with order, limit, and return', () => {
		const query = db.delete(users)
			.orderBy(asc(users.createdAt))
			.limit(100)
			.returning('before');

		const result = query.toSQL();
		expect(result.sql).toContain('delete from `users`');
		expect(result.sql).toContain('order by');
		expect(result.sql).toContain('limit');
		expect(result.sql).toMatch(/return before$/);
	});

	it('params are numbered correctly across query', () => {
		const query = db.select()
			.from(users)
			.where(and(
				eq(users.name, 'Alice'),
				gt(users.age, 18),
				eq(users.active, true),
			))
			.limit(5)
			.offset(10);

		const result = query.toSQL();
		expect(result.params).toEqual(['Alice', 18, true, 5, 10]);
		expect(result.sql).toContain('$_1');
		expect(result.sql).toContain('$_2');
		expect(result.sql).toContain('$_3');
		expect(result.sql).toContain('$_4');
		expect(result.sql).toContain('$_5');
	});
});
