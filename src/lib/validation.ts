import { z } from "zod";
import { isValidHttpsUrlOrEmpty } from "./security";

export const registerSchema = z.object({
  username: z
    .string()
    .min(3, "Username must be at least 3 characters")
    .max(30, "Username must be at most 30 characters")
    .regex(/^[a-zA-Z0-9_.]+$/, "Only letters, numbers, underscores, and dots allowed")
    .transform((v) => v.toLowerCase()),
  email: z.string().email("Invalid email").max(255).transform((v) => v.toLowerCase()),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(100, "Password too long"),
  fullName: z.string().max(80).optional().default(""),
});

export const loginSchema = z.object({
  identifier: z.string().min(1, "Email or username is required").max(255),
  password: z.string().min(1, "Password is required").max(100),
});

export const updateProfileSchema = z.object({
  fullName: z.string().max(80).optional(),
  bio: z.string().max(300).optional(),
  website: z
    .string()
    .max(255)
    .optional()
    .nullable()
    .refine((v) => isValidHttpsUrlOrEmpty(v), {
      message: "Website must start with https://",
    }),
  isPrivate: z.boolean().optional(),
  avatarUrl: z.string().max(500).optional().nullable(),
});

export const createPostSchema = z.object({
  caption: z.string().max(2200).optional().default(""),
  location: z.string().max(120).optional().nullable(),
  media: z
    .array(
      z.object({
        url: z.string().min(1).max(1000),
        publicId: z.string().max(300).optional().nullable(),
        altText: z.string().max(300).optional().default(""),
        aspectRatio: z.enum(["1:1", "4:5", "16:9"]).optional().default("1:1"),
        width: z.number().int().positive().optional().nullable(),
        height: z.number().int().positive().optional().nullable(),
      })
    )
    .min(1, "At least one image is required")
    .max(10, "Maximum 10 images per carousel"),
});

export const createCommentSchema = z.object({
  body: z.string().min(1, "Comment cannot be empty").max(1000),
  parentId: z.string().uuid().optional().nullable(),
});

export const createStorySchema = z.object({
  mediaUrl: z.string().min(1).max(1000),
  caption: z.string().max(200).optional().nullable(),
});

export const createReportSchema = z
  .object({
    targetType: z.enum(["post", "comment", "user"]),
    targetPostId: z.string().uuid().optional().nullable(),
    targetCommentId: z.string().uuid().optional().nullable(),
    targetUserId: z.string().uuid().optional().nullable(),
    reason: z.string().min(3, "Reason is required").max(500),
  })
  .refine(
    (data) => {
      if (data.targetType === "post") return !!data.targetPostId;
      if (data.targetType === "comment") return !!data.targetCommentId;
      if (data.targetType === "user") return !!data.targetUserId;
      return false;
    },
    { message: "Target ID is required for the selected report type" }
  );
