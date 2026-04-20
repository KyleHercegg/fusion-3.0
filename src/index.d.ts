// TypeScript declarations for Fusion 3.0.
// Mirrors src/Types.luau and src/init.luau.

declare namespace Fusion {
	// --- Core value types ---------------------------------------------------

	export interface Error {
		type: "Error";
		raw: string;
		message: string;
		trace: string;
		context?: string;
	}

	export type Animatable =
		| number
		| CFrame
		| Color3
		| ColorSequenceKeypoint
		| DateTime
		| NumberRange
		| NumberSequenceKeypoint
		| PhysicalProperties
		| Ray
		| Rect
		| Region3
		| Region3int16
		| UDim
		| UDim2
		| Vector2
		| Vector2int16
		| Vector3
		| Vector3int16;

	export type Task =
		| Instance
		| RBXScriptConnection
		| (() => void)
		| { destroy(this: defined): void }
		| { Destroy(this: defined): void }
		| Array<Task>;

	export type Scope<Constructors = Fusion> = Array<Task> & Constructors;

	export interface ScopedObject {
		scope?: Scope<unknown>;
		oldestTask: unknown;
	}

	export interface Version {
		major: number;
		minor: number;
		isRelease: boolean;
	}

	// --- Contextual ---------------------------------------------------------

	export interface ContextualIsMethods {
		during<R, A extends Array<unknown>>(callback: (...args: A) => R, ...args: A): R;
	}

	export interface Contextual<T> {
		type: "Contextual";
		now(): T;
		is(value: T): ContextualIsMethods;
	}

	export type ContextualConstructor = <T>(defaultValue: T) => Contextual<T>;

	// --- Graph & state ------------------------------------------------------

	export interface GraphObject extends ScopedObject {
		createdAt: number;
		dependencySet: Map<GraphObject, unknown>;
		dependentSet: Map<GraphObject, unknown>;
		lastChange?: number;
		timeliness: "lazy" | "eager";
		validity: "valid" | "invalid" | "busy";
	}

	export interface StateObject<T> extends GraphObject {
		type: "State";
		kind: string;
		/** Do not read directly — use `peek` or a `Use` callback. */
		_EXTREMELY_DANGEROUS_usedAsValue: T;
	}

	export type UsedAs<T> = StateObject<T> | T;

	export type Use = <T>(target: UsedAs<T>) => T;

	// Value
	export interface Value<T, S = T> extends StateObject<T> {
		kind: "State";
		timeliness: "lazy";
		set(newValue: S, force?: boolean): S;
	}
	export type ValueConstructor = <T>(scope: Scope<unknown>, initialValue: T) => Value<T, T>;

	// Computed
	export interface Computed<T> extends StateObject<T> {
		kind: "Computed";
		timeliness: "lazy";
	}
	export type ComputedConstructor = <T, S>(
		scope: S & Scope<unknown>,
		callback: (use: Use, scope: S) => T,
	) => Computed<T>;

	// For*
	export interface For<KO, VO> extends StateObject<Map<KO, VO>> {
		kind: "For";
	}
	export type ForPairsConstructor = <KI, KO, VI, VO, S>(
		scope: S & Scope<unknown>,
		inputTable: UsedAs<Map<KI, VI> | ReadonlyMap<KI, VI>>,
		processor: (use: Use, scope: S, key: KI, value: VI) => LuaTuple<[KO, VO]>,
	) => For<KO, VO>;
	export type ForKeysConstructor = <KI, KO, V, S>(
		scope: S & Scope<unknown>,
		inputTable: UsedAs<Map<KI, V> | ReadonlyMap<KI, V>>,
		processor: (use: Use, scope: S, key: KI) => KO,
	) => For<KO, V>;
	export type ForValuesConstructor = <K, VI, VO, S>(
		scope: S & Scope<unknown>,
		inputTable: UsedAs<Map<K, VI> | ReadonlyMap<K, VI>>,
		processor: (use: Use, scope: S, value: VI) => VO,
	) => For<K, VO>;

	// --- Observer -----------------------------------------------------------

	export interface Observer extends GraphObject {
		type: "Observer";
		timeliness: "eager";
		onChange(callback: () => void): () => void;
		onBind(callback: () => void): () => void;
	}
	export type ObserverConstructor = (scope: Scope<unknown>, watching: unknown) => Observer;

	// --- Animation ----------------------------------------------------------

	export interface Tween<T> extends StateObject<T> {
		kind: "Tween";
	}
	export type TweenConstructor = <T>(
		scope: Scope<unknown>,
		goalState: UsedAs<T>,
		tweenInfo?: UsedAs<TweenInfo>,
	) => Tween<T>;

	export interface Spring<T> extends StateObject<T> {
		kind: "Spring";
		setPosition(newPosition: T): void;
		setVelocity(newVelocity: T): void;
		addVelocity(deltaVelocity: T): void;
	}
	export type SpringConstructor = <T>(
		scope: Scope<unknown>,
		goalState: UsedAs<T>,
		speed?: UsedAs<number>,
		damping?: UsedAs<number>,
	) => Spring<T>;

	// --- Instances ----------------------------------------------------------

	// SpecialKey is typed as an opaque symbol so it can be used as a computed
	// key in an object-literal property table: `{ [Fusion.Children]: child }`.
	// At runtime these are actually Luau tables with { type, kind, stage, apply }
	// — consumers treat them as opaque markers; Fusion's internals do the
	// reflection.
	export type SpecialKey = symbol;

	export type Child =
		| Instance
		| StateObject<Child>
		| ReadonlyMap<unknown, Child>
		| Array<Child>;

	// Per-class typed prop table. Writable properties of T are accepted as
	// either a raw value or a StateObject wrapping that value (via UsedAs).
	// Symbol keys slot in SpecialKeys (Children, OnEvent("X"), etc.) — these
	// stay `unknown` because TS can't narrow per-symbol key/value pairings.
	export type FusionProps<T extends Instance> = Partial<{
		[K in keyof WritableInstanceProperties<T>]: UsedAs<WritableInstanceProperties<T>[K]>;
	}> & {
		[key: symbol]: unknown;
	};

	// Loose fallback for APIs that don't know the instance type up front.
	export type PropertyTable = {
		[key: string]: unknown;
		[key: symbol]: unknown;
	};

	export type NewConstructor = <K extends keyof CreatableInstances>(
		scope: Scope<unknown>,
		className: K,
	) => (propertyTable: FusionProps<CreatableInstances[K]>) => CreatableInstances[K];

	export type HydrateConstructor = <T extends Instance>(
		scope: Scope<unknown>,
		target: T,
	) => (propertyTable: FusionProps<T>) => T;

	// --- Memory / Scope constructors ---------------------------------------

	// DeriveScope: takes an existing scope and optionally merges extra constructor tables.
	export interface DeriveScopeConstructor {
		<S>(scope: Scope<S>): Scope<S>;
		<S, A extends object>(scope: Scope<S>, a: A): Scope<S & A>;
		<S, A extends object, B extends object>(scope: Scope<S>, a: A, b: B): Scope<S & A & B>;
		<S, A extends object, B extends object, C extends object>(
			scope: Scope<S>,
			a: A,
			b: B,
			c: C,
		): Scope<S & A & B & C>;
		<S, A extends object, B extends object, C extends object, D extends object>(
			scope: Scope<S>,
			a: A,
			b: B,
			c: C,
			d: D,
		): Scope<S & A & B & C & D>;
		<
			S,
			A extends object,
			B extends object,
			C extends object,
			D extends object,
			E extends object,
		>(
			scope: Scope<S>,
			a: A,
			b: B,
			c: C,
			d: D,
			e: E,
		): Scope<S & A & B & C & D & E>;
	}

	// Scoped: like DeriveScope but starts from scratch rather than an existing scope.
	export interface ScopedConstructor {
		(): Scope<{}>;
		<A extends object>(a: A): Scope<A>;
		<A extends object, B extends object>(a: A, b: B): Scope<A & B>;
		<A extends object, B extends object, C extends object>(a: A, b: B, c: C): Scope<A & B & C>;
		<A extends object, B extends object, C extends object, D extends object>(
			a: A,
			b: B,
			c: C,
			d: D,
		): Scope<A & B & C & D>;
		<
			A extends object,
			B extends object,
			C extends object,
			D extends object,
			E extends object,
		>(
			a: A,
			b: B,
			c: C,
			d: D,
			e: E,
		): Scope<A & B & C & D & E>;
	}

	// --- Safe ---------------------------------------------------------------

	export type Safe = <Success, Fail>(callbacks: {
		try: () => Success;
		fallback: (err: unknown) => Fail;
	}) => Success | Fail;

	// --- External providers (advanced) --------------------------------------

	export interface ExternalProvider {
		policies: {
			allowWebLinks: boolean;
		};
		logErrorNonFatal(errorString: string): void;
		logWarn(errorString: string): void;
		doTaskImmediate(resume: () => void): void;
		doTaskDeferred(resume: () => void): void;
		startScheduler(): void;
		stopScheduler(): void;
	}

	export interface ExternalDebugger {
		startDebugging(): void;
		stopDebugging(): void;
		trackScope(scope: Scope<unknown>): void;
		untrackScope(scope: Scope<unknown>): void;
	}
}

// The shape of the Fusion module object returned by init.luau.
interface Fusion {
	version: Fusion.Version;

	Contextual: Fusion.ContextualConstructor;
	Safe: Fusion.Safe;

	// Memory
	cleanup: (task: Fusion.Task) => void;
	doCleanup: (task: Fusion.Task) => void;
	deriveScope: Fusion.DeriveScopeConstructor;
	innerScope: Fusion.DeriveScopeConstructor;
	scoped: Fusion.ScopedConstructor;

	// Graph
	Observer: Fusion.ObserverConstructor;

	// State
	peek: Fusion.Use;
	Value: Fusion.ValueConstructor;
	Computed: Fusion.ComputedConstructor;
	ForPairs: Fusion.ForPairsConstructor;
	ForKeys: Fusion.ForKeysConstructor;
	ForValues: Fusion.ForValuesConstructor;

	// Animation
	Tween: Fusion.TweenConstructor;
	Spring: Fusion.SpringConstructor;

	// Instances
	New: Fusion.NewConstructor;
	Hydrate: Fusion.HydrateConstructor;
	Child: (children: Array<Fusion.Child>) => Fusion.Child;
	Children: Fusion.SpecialKey;
	Out: (propertyName: string) => Fusion.SpecialKey;
	OnEvent: (eventName: string) => Fusion.SpecialKey;
	OnChange: (propertyName: string) => Fusion.SpecialKey;
	Attribute: (attributeName: string) => Fusion.SpecialKey;
	AttributeChange: (attributeName: string) => Fusion.SpecialKey;
	AttributeOut: (attributeName: string) => Fusion.SpecialKey;
}

declare const Fusion: Fusion;
export = Fusion;
