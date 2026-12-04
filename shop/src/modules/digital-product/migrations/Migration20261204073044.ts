import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261204073044 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "digital_download" drop constraint if exists "digital_download_token_unique";`);
    this.addSql(`create table if not exists "digital_asset" ("id" text not null, "title" text not null, "file_key" text not null, "file_name" text not null, "mime_type" text not null, "size" numeric null, "raw_size" jsonb null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "digital_asset_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_digital_asset_deleted_at" ON "digital_asset" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "digital_download" ("id" text not null, "token" text not null, "order_id" text not null, "line_item_id" text not null, "expires_at" timestamptz not null, "download_count" integer not null default 0, "max_downloads" integer not null, "asset_id" text not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "digital_download_pkey" primary key ("id"));`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_digital_download_token_unique" ON "digital_download" ("token") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_digital_download_order_id" ON "digital_download" ("order_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_digital_download_asset_id" ON "digital_download" ("asset_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_digital_download_deleted_at" ON "digital_download" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`alter table if exists "digital_download" add constraint "digital_download_asset_id_foreign" foreign key ("asset_id") references "digital_asset" ("id") on update cascade;`);
  }

  override async down(): Promise<void> {
    this.addSql(`alter table if exists "digital_download" drop constraint if exists "digital_download_asset_id_foreign";`);

    this.addSql(`drop table if exists "digital_asset" cascade;`);

    this.addSql(`drop table if exists "digital_download" cascade;`);
  }

}
