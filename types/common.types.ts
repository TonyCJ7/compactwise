export type MapToUnion<HashMap> = HashMap[keyof HashMap];

export type MayBeUndefined<T> = T | undefined;

export type UnknownRecord = Record<string, unknown>;
