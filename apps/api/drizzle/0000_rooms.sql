CREATE TABLE "players" (
	"room_id" text NOT NULL,
	"seat" smallint NOT NULL,
	"nickname" text NOT NULL,
	"token_hash" text NOT NULL,
	CONSTRAINT "players_room_id_seat_pk" PRIMARY KEY("room_id","seat"),
	CONSTRAINT "players_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "players_seat_check" CHECK ("players"."seat" in (1, 2))
);
--> statement-breakpoint
CREATE TABLE "rooms" (
	"id" text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
ALTER TABLE "players" ADD CONSTRAINT "players_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;