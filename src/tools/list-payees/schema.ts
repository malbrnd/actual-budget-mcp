import { Type, Static } from '@sinclair/typebox';

export const ListPayeesInput = Type.Object({
  q: Type.Optional(
    Type.String({ description: 'Case-insensitive substring filter on payee name.' })
  ),
});

export type ListPayeesInput = Static<typeof ListPayeesInput>;
