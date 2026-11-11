import { z } from 'zod';

import { BadgeDefinitionSchema } from './badge.js';
import { BossMissionSchema, LevelMissionSchema, type Mission } from './mission.js';
import { I18nTextSchema, IdSchema, LocaleSchema, SemverSchema } from './primitives.js';
import { LearnerSettingSchema } from './settings.js';

/** Version of the manifest format itself (not of the course). */
export const COURSE_MANIFEST_SCHEMA_VERSION = 1;

export const SkillSchema = z.strictObject({
  id: IdSchema,
  name: I18nTextSchema,
  description: I18nTextSchema.optional(),
  /** Parent skill, to build a skill tree. */
  parent: IdSchema.optional(),
  icon: z.string().min(1).optional(),
});
export type Skill = z.infer<typeof SkillSchema>;

/** A narrative rank (e.g. "Escudero"), granted when a level is completed. */
export const RankSchema = z.strictObject({
  id: IdSchema,
  title: I18nTextSchema,
  description: I18nTextSchema.optional(),
});
export type Rank = z.infer<typeof RankSchema>;

/** Region of the course map that represents a level. */
export const MapRegionSchema = z.strictObject({
  id: IdSchema,
  name: I18nTextSchema,
  description: I18nTextSchema.optional(),
  /** Position on the map, in percent of its width/height. */
  position: z
    .strictObject({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) })
    .optional(),
  art: z.string().min(1).optional(),
});
export type MapRegion = z.infer<typeof MapRegionSchema>;

export const LevelSchema = z.strictObject({
  id: IdSchema,
  title: I18nTextSchema,
  summary: I18nTextSchema.optional(),
  region: MapRegionSchema,
  /** Rank granted when the level is completed (its boss defeated, or all missions if no boss). */
  grantsRank: RankSchema.optional(),
  missions: z.array(LevelMissionSchema).min(1),
  boss: BossMissionSchema.optional(),
});
export type Level = z.infer<typeof LevelSchema>;

/** Course-specific narrative and art. Hosts may ignore it. */
export const CourseThemeSchema = z.strictObject({
  narrative: I18nTextSchema.optional(),
  /** Rank of a learner who just started the course. */
  startingRank: RankSchema.optional(),
  /** Asset keys → course-relative paths. */
  art: z.record(IdSchema, z.string().min(1)).optional(),
});
export type CourseTheme = z.infer<typeof CourseThemeSchema>;

export const CourseManifestSchema = z.strictObject({
  schemaVersion: z.literal(COURSE_MANIFEST_SCHEMA_VERSION),
  id: IdSchema,
  /** Version of the course content (semver). Recorded in events and receipts. */
  version: SemverSchema,
  locales: z.strictObject({
    default: LocaleSchema,
    /** Every I18nText of the course must have all of these. */
    supported: z.array(LocaleSchema).min(1),
  }),
  title: I18nTextSchema,
  description: I18nTextSchema,
  theme: CourseThemeSchema.optional(),
  /** Learner settings the course needs (generic key/value facts about the learner). */
  settings: z.array(LearnerSettingSchema).optional(),
  skills: z.array(SkillSchema),
  badges: z.array(BadgeDefinitionSchema),
  levels: z.array(LevelSchema).min(1),
});
export type CourseManifest = z.infer<typeof CourseManifestSchema>;

/** Every mission of the course in map order (level missions, then the level boss). */
export function allMissions(manifest: CourseManifest): Mission[] {
  return manifest.levels.flatMap((level) =>
    level.boss === undefined ? [...level.missions] : [...level.missions, level.boss],
  );
}

/**
 * Identity helper for authors: gives type checking and autocompletion to a manifest literal.
 * Validation still happens with `validateCourse`.
 */
export function defineCourse(manifest: CourseManifest): CourseManifest {
  return manifest;
}
