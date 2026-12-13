/* AWS db.js v2.0.1 by mbf. */

// ExpressionAttributes default config
const DEFAULT_OPTIONS = {
  /** override this to change AttributeName prefix **(MUST START WITH `#`)** */
  namePrefix: '#n',
  /** override this to change AttributeValue prefix **(MUST START WITH `:`)** */
  valuePrefix: ':v',
  /** whether to reuse already-stored variables if they come up again. */
  reuseVars: true,
  /** override this to change how Attribute refs are created */
  makeRef(i: number, prefix: string) {
    return `${prefix}${i.toString(16)}`;
  },
};
export type ExpressionAttributesOptions = Partial<typeof DEFAULT_OPTIONS>;

/**
 * @description Stores values passed into a DynamoDB expression,
 * protecting against command injection. \
 * The N() and V() functions take the passed variable, create a
 * new Expression Attribute for it, and return the key.
 *
 * @usage
 *
 * Instantiate an instance by calling `ExpressionAttributes()` before creating a new Command.
 *
 * When creating your expression, wrap each name or value passed in
 * with the N() and V() functions.
 *
 * *After all names and values have been passed in*, include the
 * ExpressionAttribute maps by adding `...expressionAttributes()`
 * to your command parameters.
 *
 * @example
 * // YOUR CODE:
 *
 * const data = { // search i want to run...
 *   primary: { key: 'my-primary-key', value: '1' },
 *   sort: { key: 'my-sort-key', low: 2, high: 3 },
 * };
 *
 * // building query...
 * const { N, V, expressionAttributes } = ExpressionAttributes();
 * const params: QueryCommandInput = {
 *   TableName: 'my-table',
 *   KeyConditionExpression:
 *     `${N(data.primary.key)} = ${V(data.primary.value)} AND ` +
 *     `${N(data.sort.key)} BETWEEN ${V(data.sort.low)} AND ${V(data.sort.high)}`,
 *   ...expressionAttributes(),
 * };
 * client.send(new QueryCommand(params));
 *
 * // WHICH RESULTS IN:
 *
 * const params = {
 *   TableName: 'my-table',
 *   KeyConditionExpression: '#n0 = :v0 AND #n1 BETWEEN :v1 AND :v2',
 *   ExpressionAttributeNames: {
 *     '#n0': 'my-primary-key',
 *     '#n1': 'my-sort-key',
 *   },
 *   ExpressionAttributeValues: {
 *     ':v0': '1',
 *     ':v1': 2,
 *     ':v2': 3,
 *   },
 * };
 *
 */
export function ExpressionAttributes(
  options_: ExpressionAttributesOptions = {},
) {
  // CONFIGURE OPTIONS

  const opts = {
    ...DEFAULT_OPTIONS,
    ...Object.fromEntries(
      Object.entries(options_).filter(([, v]) => typeof v !== 'undefined'),
    ),
  };

  // STORAGE

  // items mapped backwards for efficient deduping
  const store = {
    // { name : ref }
    names: new Map<string, string>(),
    // { value : ref }
    vals: new Map<unknown, string>(),
  };

  function storeAttribute<T>(map: Map<T, string>, prefix: string, value: T) {
    // if value already exists, reuse it!
    if (opts.reuseVars && map.has(value)) return map.get(value);

    // otherwise create a new one
    const ref = opts.makeRef(map.size, prefix);
    map.set(value, ref);
    return ref;
  }

  // EXPORTS

  return {
    /** encode an ExpressionAttributeName */
    N(n: string) {
      return storeAttribute(store.names, opts.namePrefix, n);
    },
    /** encode an ExpressionAttributeValue */
    V(v: unknown) {
      return storeAttribute(store.vals, opts.valuePrefix, v);
    },

    /**
     * get attribute objects. include with spread operator.
     *
     * the attributes are lazy getters, so the maps reflect the store at read
     * time. maps are omitted when empty.
     */
    expressionAttributes() {
      return {
        get ExpressionAttributeNames() {
          if (!store.names.size) return undefined;
          return Object.fromEntries(
            store.names.entries().map(([v, k]) => [k, v]),
          );
        },
        get ExpressionAttributeValues() {
          if (!store.vals.size) return undefined;
          return Object.fromEntries(
            store.vals.entries().map(([v, k]) => [k, v]),
          );
        },
      };
    },
  };
}
