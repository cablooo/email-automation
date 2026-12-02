import { CATEGORIES, type Category } from '@shared/types';

export const categoryLabel = (c: Category) => CATEGORIES.find((x) => x.id === c)?.label ?? c;
