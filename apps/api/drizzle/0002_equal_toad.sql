ALTER TABLE "rooms" ADD COLUMN "mode" text DEFAULT 'own' NOT NULL;--> statement-breakpoint
ALTER TABLE "rooms" ADD COLUMN "started" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_mode_check" CHECK ("rooms"."mode" in ('own', 'opponent'));