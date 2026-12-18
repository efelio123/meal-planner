# WorkManager 2.10.5 uses Room reflection to construct its generated database.
# Room keeps the class name but R8 full mode may still remove this constructor.
# Keep only that entry point; retain normal release shrinking/optimization.
-keep class androidx.work.impl.WorkDatabase_Impl {
    public <init>();
}

# Glance also creates the widget's tap callbacks through their public no-arg
# constructors. Its bundled rule preserves their names, not these entry points.
-keep class expo.modules.mealplannerwidgets.* implements androidx.glance.appwidget.action.ActionCallback {
    public <init>();
}
