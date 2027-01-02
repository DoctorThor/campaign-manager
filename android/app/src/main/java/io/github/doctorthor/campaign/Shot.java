package io.github.doctorthor.campaign;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;

/** Where the camera app puts a photo of a book page: one file in this app's cache, which the camera may write only while it is asked to. It never gets into the gallery. */
public class Shot extends ContentProvider {
    private static File dir(Context c) { File d = new File(c.getCacheDir(), "shots"); d.mkdirs(); return d; }
    private static File file(Context c, Uri u) { String n = String.valueOf(u.getLastPathSegment()); return n.matches("page-\\d+\\.jpg") ? new File(dir(c), n) : null; }
    /** A place for the next photo. The ones before it have been read by now. */
    static Uri next(Context c) {
        File[] old = dir(c).listFiles(); if (old != null) for (File f : old) f.delete();
        return Uri.parse("content://" + c.getPackageName() + ".shot/page-" + System.currentTimeMillis() + ".jpg");
    }
    static boolean taken(Context c, Uri u) { File f = file(c, u); return f != null && f.length() > 0; }

    @Override public boolean onCreate() { return true; }
    @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
        File f = file(getContext(), u); if (f == null) throw new FileNotFoundException(); return ParcelFileDescriptor.open(f, ParcelFileDescriptor.parseMode(mode));
    }
    @Override public String getType(Uri u) { return "image/jpeg"; }
    @Override public Cursor query(Uri u, String[] want, String s, String[] a, String o) {
        File f = file(getContext(), u); if (f == null) return null; String[] cols = want != null ? want : new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE }; MatrixCursor c = new MatrixCursor(cols); MatrixCursor.RowBuilder r = c.newRow();
        for (String k : cols) r.add(OpenableColumns.DISPLAY_NAME.equals(k) ? f.getName() : OpenableColumns.SIZE.equals(k) ? (Object) f.length() : null); return c;
    }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
}
